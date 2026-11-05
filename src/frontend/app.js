
let bins = [];
let selectedBin = null;
let serviceRecords = [];

const input = document.getElementById("binIdInput");
const lookupBtn = document.getElementById("lookupBtn");
const lookupMessage = document.getElementById("lookupMessage");
const binInfo = document.getElementById("binInfo");
const submitMessage = document.getElementById("submitMessage");

function loadBin(binId) {
    const normalized = String(binId || "").trim().toUpperCase();
    selectedBin = bins.find(bin => String(bin.id).trim().toUpperCase() === normalized);

    if (!selectedBin) {
        binInfo.classList.add("hidden");
        lookupMessage.textContent = "Bin not found. Check the Bin ID and try again.";
        return false;
    }

    document.getElementById("binId").textContent = selectedBin.id;
    document.getElementById("building").textContent = selectedBin.building || "Not specified";
    document.getElementById("location").textContent = selectedBin.location || "Not specified";
    document.getElementById("wasteStream").textContent = selectedBin.wasteStream || "Not specified";
    document.getElementById("container").textContent = selectedBin.container || "Not specified";

    binInfo.classList.remove("hidden");
    lookupMessage.textContent = "Bin loaded successfully.";
    return true;
}

lookupBtn.addEventListener("click", () => loadBin(input.value));
input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        event.preventDefault();
        loadBin(input.value);
    }
});

// Load inventory first, then process the QR-code URL. This avoids a race
// where the URL is read before the CSV has finished loading.
fetch("/data/bin-inventory.csv")
    .then(response => {
        if (!response.ok) throw new Error(`Inventory request failed (${response.status})`);
        return response.text();
    })
    .then(csvText => {
        const result = Papa.parse(csvText, {
            header: true,
            dynamicTyping: false,
            skipEmptyLines: true
        });

        bins = result.data
            .filter(row => row["Bin ID"])
            .map(row => ({
                id: String(row["Bin ID"]).trim().toUpperCase(),
                account: row["Account #"],
                building: row["Building / Service Location"],
                location: row["Exact Bin Location"],
                wasteStream: row["Waste Stream"],
                container: row["Container Size"],
                pickupFrequency: row["Current Pickup Frequency / Week"],
                serviceDays: row["Current Service Days"],
                active: row["Active"]
            }));

        console.log("Bins loaded:", bins.length);

        const params = new URLSearchParams(window.location.search);
        const binFromUrl = params.get("bin");
        if (binFromUrl) {
            input.value = binFromUrl;
            loadBin(binFromUrl);
        }
    })
    .catch(error => {
        console.error("Error loading bin inventory:", error);
        lookupMessage.textContent = "Could not load bin inventory. Check that the server is running and the CSV is in the data folder.";
    });

// Load existing service records for the demo dashboard.
fetch("/data/sample-service-records.csv")
    .then(response => {
        if (!response.ok) throw new Error(`Service-record request failed (${response.status})`);
        return response.text();
    })
    .then(csvText => {
        const result = Papa.parse(csvText, {
            header: true,
            dynamicTyping: true,
            skipEmptyLines: true
        });
        serviceRecords = result.data;
        updateDashboard();
    })
    .catch(error => {
        console.error("Error loading service records:", error);
        updateDashboard();
    });

const serviceCompleted = document.getElementById("serviceCompleted");
const reasonFields = document.getElementById("serviceIncomplete");
const reasonSelect = document.getElementById("serviceIncompleteReason");
const noteFields = document.getElementById("serviceIncompleteExplanation");
const noteInput = document.getElementById("driverExplanation");

function updateServiceFields() {
    const incomplete = serviceCompleted.value === "No";

    reasonFields.hidden = !incomplete;
    reasonSelect.disabled = !incomplete;
    reasonSelect.required = incomplete;

    if (!incomplete) reasonSelect.value = "";

    const needsExplanation = incomplete && reasonSelect.value === "other";
    noteFields.hidden = !needsExplanation;
    noteInput.disabled = !needsExplanation;
    noteInput.required = needsExplanation;

    if (!needsExplanation) noteInput.value = "";
}

serviceCompleted.addEventListener("change", updateServiceFields);
reasonSelect.addEventListener("change", updateServiceFields);
updateServiceFields();

document.getElementById("serviceForm").addEventListener("submit", event => {
    event.preventDefault();

    if (!selectedBin) {
        submitMessage.textContent = "Load a bin before submitting a service record.";
        return;
    }

    const fullnessText = document.getElementById("fullness").value;
    const record = {
        binId: selectedBin.id,
        driver: document.getElementById("driver").value.trim(),
        fullness: Number(fullnessText.replace("%", "")),
        contamination: document.getElementById("contamination").value,
        overflow: document.getElementById("overflow").value,
        serviceCompleted: serviceCompleted.value,
        notServicedReason: serviceCompleted.value === "No" ? reasonSelect.value : "",
        notServicedExplanation: serviceCompleted.value === "No" && reasonSelect.value === "other"
            ? noteInput.value.trim() : "",
        damaged: document.getElementById("damaged").value,
        comments: document.getElementById("comments").value.trim()
    };

    const now = new Date();
    const payload = {
        service_id: Date.now(),
        bin_id: selectedBin.id,
        driver: record.driver,
        date: now.toISOString().split("T")[0],
        time: now.toTimeString().slice(0, 5),
        fullness: record.fullness,
        contamination: record.contamination,
        overflow: record.overflow,
        service_completed: record.serviceCompleted,
        damaged: record.damaged,
        comments: record.comments,
        not_serviced_reason: record.notServicedReason,
        not_serviced_explanation: record.notServicedExplanation
    };

    submitMessage.textContent = "Saving service record...";

    fetch("/api/service-records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
    })
        .then(async response => {
            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(data.message || "Could not save service record.");
            }
            return data;
        })
        .then(data => {
            serviceRecords.push({
                bin_id: record.binId,
                fullness: record.fullness,
                overflow: record.overflow,
                contamination: record.contamination
            });
            updateDashboard();

            submitMessage.textContent = `Service record saved for ${selectedBin.id}.`;
            document.getElementById("serviceForm").reset();
            updateServiceFields();
        })
        .catch(error => {
            console.error("Submit error:", error);
            submitMessage.textContent = error.message || "Could not submit the record. Please try again.";
        });
});

function updateDashboard() {
    document.getElementById("pickupCount").textContent = serviceRecords.length;

    if (serviceRecords.length === 0) {
        document.getElementById("avgFullness").textContent = "0%";
        document.getElementById("overflowCount").textContent = "0";
        document.getElementById("contaminationCount").textContent = "0";
        return;
    }

    const average = serviceRecords.reduce((sum, record) => {
        return sum + Number(record.fullness || 0);
    }, 0) / serviceRecords.length;

    document.getElementById("avgFullness").textContent = `${Math.round(average)}%`;
    document.getElementById("overflowCount").textContent =
        serviceRecords.filter(record => record.overflow === "Yes").length;
    document.getElementById("contaminationCount").textContent =
        serviceRecords.filter(record => record.contamination === "Yes").length;
}
