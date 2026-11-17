let selectedBin = null;
let lookupVersion = 0;
let saving = false;
let serviceRecords = [];

fetch("/api/service-records")
    .then(async response => {
        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.message || "Could not load service records"
            );
        }

        return data;
    })
    .then(data => {
        serviceRecords = data;

        console.log(
            "Service records loaded from Smartsheet:",
            serviceRecords.length
        );

        updateDashboard();
    })
    .catch(error => {
        console.error(
            "Error loading service records:",
            error
        );
    });

const input = document.getElementById("binIdInput");
const lookupBtn = document.getElementById("lookupBtn");
const lookupMessage = document.getElementById("lookupMessage");
const binInfo = document.getElementById("binInfo");

async function loadBin(binId) {
    const version = ++lookupVersion;
    selectedBin = null;
    binInfo.classList.add("hidden");
    const normalized = binId.trim().toUpperCase();

    if (!normalized) {
        binInfo.classList.add("hidden");
        lookupMessage.textContent = "Enter a Bin ID.";
        selectedBin = null;
        return;
    }

    try {
        const response = await fetch(`/api/bins/${encodeURIComponent(normalized)}`);
        const data = await response.json();
        if (version !== lookupVersion) return;

        if (!response.ok) {
            selectedBin = null;
            binInfo.classList.add("hidden");
            lookupMessage.textContent = data.error || "Bin not found.";
            return;
        }

        selectedBin = data;

        document.getElementById("binId").textContent =
            selectedBin.id;

        document.getElementById("building").textContent =
            selectedBin.building;

        document.getElementById("location").textContent =
            selectedBin.location || "Not specified";

        document.getElementById("wasteStream").textContent =
            selectedBin.wasteStream;

        document.getElementById("container").textContent =
            selectedBin.container;

        binInfo.classList.remove("hidden");
        lookupMessage.textContent = "Bin loaded successfully.";

    } catch (error) {
        if (version !== lookupVersion) return;
        console.error("Bin lookup error:", error);

        selectedBin = null;
        binInfo.classList.add("hidden");
        lookupMessage.textContent =
            "Could not load bin information.";
    }
}

input.addEventListener("input", () => {
    lookupVersion++;
    selectedBin = null;
    binInfo.classList.add("hidden");
    lookupMessage.textContent = "Load the bin to confirm your selection.";
});
lookupBtn.addEventListener("click", () => loadBin(input.value));

const serviceCompleted = document.getElementById("serviceCompleted");
const reasonFields = document.getElementById("serviceIncomplete");
const reasonSelect = document.getElementById("serviceIncompleteReason");
const noteFields = document.getElementById("serviceIncompleteExplanation");
const noteInput = document.getElementById("driverExplanation");

function updateServiceFields() {
    noteInput.setCustomValidity("");
    const incomplete = serviceCompleted.value == "No";

    reasonFields.hidden = !incomplete;
    reasonSelect.disabled = !incomplete;
    reasonSelect.required = incomplete;

    if (!incomplete) {
        reasonSelect.value = "";
    }

    const needsExplanation = incomplete && reasonSelect.value == "other";

    noteFields.hidden = !needsExplanation;
    noteInput.disabled = !needsExplanation;
    noteInput.required = needsExplanation;

    if (!needsExplanation) {
        noteInput.value = "";
    }
}

serviceCompleted.addEventListener("change", updateServiceFields);
reasonSelect.addEventListener("change", updateServiceFields);
updateServiceFields();

document.getElementById("serviceForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if (saving) return;
  const form = event.target;
  const driverInput = document.getElementById("driver");
  driverInput.setCustomValidity(driverInput.value.trim() ? "" : "Enter your name.");
  noteInput.setCustomValidity(noteInput.required && !noteInput.value.trim() ? "Explain what happened." : "");
  if (!form.reportValidity()) return;

  if (!selectedBin) {
    document.getElementById("submitMessage").textContent = "Load a bin before submitting a service record.";
    return;
  }

  const fullnessText = document.getElementById("fullness").value;

  const record = {
    binId: selectedBin.id,
    driver: document.getElementById("driver").value.trim(),
    dateTime: new Date().toLocaleString(),
    fullness: Number(fullnessText.replace("%", "")),
    contamination: document.getElementById("contamination").value,
    overflow: document.getElementById("overflow").value,
    serviceCompleted: document.getElementById("serviceCompleted").value,
    notServicedReason: serviceCompleted.value === "No" ? reasonSelect.value : "",
    notServicedExplanation: serviceCompleted.value === "No" && reasonSelect.value == "other" ? noteInput.value.trim() : "",
    damaged: document.getElementById("damaged").value,
    comments: document.getElementById("comments").value
  };

    const submittedBinId = selectedBin.id;
    const stamp = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).formatToParts(new Date());
    const part = type => stamp.find(p => p.type === type).value;
    const campusDate = `${part("year")}-${part("month")}-${part("day")}`;
    const campusTime = `${part("hour")}:${part("minute")}`;
    saving = true;
    const controls = [...form.elements, input, lookupBtn];
    const disabledBefore = controls.map(control => control.disabled);
    controls.forEach(control => { control.disabled = true; });
    document.getElementById("submitMessage").textContent = "Saving service record…";
    fetch("/api/service-records", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            bin_id: submittedBinId,
            driver: record.driver,
            date: campusDate,
            time: campusTime,
            fullness: record.fullness,
            contamination: record.contamination,
            overflow: record.overflow,
            service_completed: record.serviceCompleted,
            not_serviced_reason: record.notServicedReason,
            not_serviced_explanation: record.notServicedExplanation,
            damaged: record.damaged,
            comments: record.comments,
        })
    })
        .then(response => response.json())
        .then(data => {
            if (!data.success) {
                document.getElementById("submitMessage").textContent = data.message;
                return;
            }

            if (data.success) {

                // Keep the instant dashboard update
                serviceRecords.push({
                    service_id: data.service_id,
                    bin_id: submittedBinId,
                    driver: record.driver,
                    fullness: record.fullness,
                    contamination: record.contamination,
                    overflow: record.overflow,
                    service_completed: record.serviceCompleted,
                    not_serviced_reason: record.notServicedReason,
                    not_serviced_explanation: record.notServicedExplanation,
                    damaged: record.damaged,
                    comments: record.comments
                });

                updateDashboard();

                document.getElementById("submitMessage").textContent =
                    `Service record saved for ${submittedBinId}.`;

                event.target.reset();
                updateServiceFields();
            }
        })
        .catch(error => {
            console.error("Submit error:", error);
            document.getElementById("submitMessage").textContent =
                "Could not confirm the save. Check Records before submitting again.";
        }).finally(() => {
            saving = false;
            controls.forEach((control, index) => { control.disabled = disabledBefore[index]; });
            updateServiceFields();
        });
});

function updateDashboard() {
    document.getElementById("pickupCount").textContent =
        serviceRecords.length;

    if (serviceRecords.length === 0) {
        document.getElementById("avgFullness").textContent = "0%";
        document.getElementById("overflowCount").textContent = "0";
        document.getElementById("contaminationCount").textContent = "0";
        return;
    }

    const avg =
        serviceRecords.reduce((sum, record) => {
            return sum + Number(record.fullness);
        }, 0) / serviceRecords.length;

    document.getElementById("avgFullness").textContent =
        `${Math.round(avg)}%`;

    document.getElementById("overflowCount").textContent =
        serviceRecords.filter(record => record.overflow === "Yes").length;

    document.getElementById("contaminationCount").textContent =
        serviceRecords.filter(record => record.contamination === "Yes").length;
}

// Supports demo QR-style links such as:
// index.html?bin=BIN003
const params = new URLSearchParams(window.location.search);
const binFromUrl = params.get("bin");

if (binFromUrl) {
  input.value = binFromUrl;
  loadBin(binFromUrl);
}

// Clear custom errors as the driver corrects the fields.
document.getElementById("driver").addEventListener("input", event => event.target.setCustomValidity(""));
noteInput.addEventListener("input", () => noteInput.setCustomValidity(""));
