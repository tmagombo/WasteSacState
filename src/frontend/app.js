let selectedBin = null;
let lookupVersion = 0;
let saving = false;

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

    document.getElementById("submitMessage").textContent = "Uploading photo…";
    let photoPath = null;
    uploadPhoto(submittedBinId, campusDate)
        .then(path => {
            photoPath = path;
            document.getElementById("submitMessage").textContent = "Saving service record…";
            return fetch("/api/service-records", {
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
                    photo: photoPath,
                })
            });
        })
        .then(response => response.json())
        .then(data => {
            if (!data.success) {
                document.getElementById("submitMessage").textContent = data.message;
                return;
            }

            if (data.success) {
                document.getElementById("submitMessage").textContent =
                    `Service record saved for ${submittedBinId}.`;

                event.target.reset();
                updateServiceFields();
            }
        })
        .catch(error => {
            console.error("Submit error:", error);
            document.getElementById("submitMessage").textContent = photoPath
                ? "Could not confirm the save. Check Records before submitting again."
                : "Could not upload the photo. Check your connection and try again.";
        }).finally(() => {
            saving = false;
            controls.forEach((control, index) => { control.disabled = disabledBefore[index]; });
            updateServiceFields();
        });
});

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

// The driver is whoever is logged in (see auth.js): fill in their name and
// lock the field. The server saves the account's name either way.
window.Auth?.ready.then(({ user }) => {
  const driverInput = document.getElementById("driver");
  // Same name the server saves: full_name set by an admin, otherwise the email
  const name = user.app_metadata?.full_name || user.email;
  driverInput.defaultValue = name; // so form.reset() after saving keeps it
  driverInput.value = name;
  driverInput.readOnly = true;
});

// Photo of the pickup: required on every record (the "required" is in index.html)
const photoRequirement = document.getElementById("photoRequirement");

//shrink size of each uploaded photo to make the most use out of our storage. save as jpeg
const PHOTO_MAX_SIZE = 1280;
const PHOTO_QUALITY = 0.7

async function shrinkPhoto(file) {
    //load photo into an image
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
        await image.decode();
    }
    finally {
        URL.revokeObjectURL(url);
    }

    //draw it smaller on a canvas
    const scale = Math.min(1, PHOTO_MAX_SIZE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);

    //save as jpeg
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not shrink the photo.")),
        "image/jpeg",
        PHOTO_QUALITY
        );
    })
}

//upload photo to supabase storage with driver's information. File name is bin ID and date
async function uploadPhoto(binId, date) {
    const photo = await shrinkPhoto(photoRequirement.files[0]);
    const { client } = await window.Auth.ready;
    const path = `${binId}/${date}-${Date.now()}.jpg`;

    const { error } = await client.storage.from("service-photos").upload(path, photo, { contentType: "image/jpeg", upsert: false});

    if (error) {
        throw error;
    }
    return path;
}

