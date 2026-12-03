let allBins = [];
let currentPage = 1;
const PAGE_SIZE = 20;

const baseUrlInput = document.getElementById("baseUrl");
const searchInput = document.getElementById("searchInput");
const qrGrid = document.getElementById("qrGrid");
const statusMessage = document.getElementById("status");
const generateBtn = document.getElementById("generateBtn");
const printBtn = document.getElementById("printBtn");
const binStatusFilter = document.getElementById("binStatusFilter");

const pagination = document.createElement("div");
pagination.id = "qrPagination";
pagination.style.display = "flex";
pagination.style.alignItems = "center";
pagination.style.justifyContent = "center";
pagination.style.gap = "12px";
pagination.style.flexWrap = "wrap";
pagination.style.margin = "20px 0";
qrGrid.insertAdjacentElement("afterend", pagination);

const editDialog = document.getElementById("editBinDialog");
const editForm = document.getElementById("editBinForm");
const editError = document.getElementById("editBinError");
const saveBinBtn = document.getElementById("saveBinBtn");
let editingRowId = null;

const editableFields = [
    "Bin ID",
    "Account #",
    "Building / Service Location",
    "Exact Bin Location",
    "Waste Stream",
    "Container Size",
    "Current Pickup Frequency / Week",
    "Current Service Days"
];

const defaultFormUrl = new URL("index.html", window.location.href);
defaultFormUrl.search = "";
defaultFormUrl.hash = "";
baseUrlInput.value = defaultFormUrl.href;

function authFetch(url, options = {}) {
    // auth.js in this project adds the Supabase bearer token to fetch requests.
    return fetch(url, options);
}

async function readApiResponse(response) {
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        throw new Error(data.message || data.error || `Request failed (${response.status})`);
    }
    return data;
}

async function loadBins() {
    statusMessage.textContent = "Loading bin inventory...";
    try {
        const response = await authFetch("/api/bins");
        const data = await readApiResponse(response);

        if (!Array.isArray(data)) {
            throw new Error("The bin inventory API did not return a list of bins.");
        }

        // Keep both active and inactive rows so admins can reactivate bins.
        // Each row includes its Smartsheet row ID from the server.
        allBins = data.filter(row => row["Bin ID"]);

        currentPage = 1;
        renderQrCodes();
    } catch (error) {
        console.error("Bin inventory load error:", error);
        qrGrid.innerHTML = "";
        pagination.innerHTML = "";
        statusMessage.textContent = `Could not load bin inventory: ${error.message}`;
    }
}

function makeBinUrl(binId) {
    const rawBase = baseUrlInput.value.trim();
    if (!rawBase) throw new Error("Enter the service form URL first.");
    const url = new URL(rawBase);
    url.searchParams.set("bin", binId);
    return url.toString();
}

function getFilteredBins() {
    const term = searchInput.value.trim().toLowerCase();
    const requestedStatus = binStatusFilter.value;
    return allBins.filter(bin => {
        const isActive = String(bin["Active"]).trim().toLowerCase() === "yes";
        if (requestedStatus === "active" && !isActive) return false;
        if (requestedStatus === "inactive" && isActive) return false;

        const searchable = [
            bin["Bin ID"],
            bin["Building / Service Location"],
            bin["Exact Bin Location"],
            bin["Waste Stream"]
        ].join(" ").toLowerCase();
        return searchable.includes(term);
    });
}

function renderPagination(totalPages, totalFiltered) {
    pagination.innerHTML = "";
    if (totalFiltered === 0) return;

    const previousBtn = document.createElement("button");
    previousBtn.type = "button";
    previousBtn.textContent = "Previous";
    previousBtn.disabled = currentPage === 1;
    previousBtn.addEventListener("click", () => {
        if (currentPage > 1) {
            currentPage--;
            renderQrCodes();
        }
    });

    const pageLabel = document.createElement("span");
    pageLabel.textContent = `Page ${currentPage} of ${totalPages}`;

    const nextBtn = document.createElement("button");
    nextBtn.type = "button";
    nextBtn.textContent = "Next";
    nextBtn.disabled = currentPage === totalPages;
    nextBtn.addEventListener("click", () => {
        if (currentPage < totalPages) {
            currentPage++;
            renderQrCodes();
        }
    });

    pagination.append(previousBtn, pageLabel, nextBtn);
}

function renderQrCodes() {
    qrGrid.innerHTML = "";
    pagination.innerHTML = "";

    if (typeof QRCode === "undefined") {
        statusMessage.textContent =
            "The QR-code library did not load. Check your internet connection and refresh.";
        return;
    }

    const filtered = getFilteredBins();
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    currentPage = Math.min(Math.max(currentPage, 1), totalPages);

    const startIndex = (currentPage - 1) * PAGE_SIZE;
    const pageBins = filtered.slice(startIndex, startIndex + PAGE_SIZE);

    if (pageBins.length === 0) {
        statusMessage.textContent = binStatusFilter.value === "inactive"
            ? "No matching deactivated bins found."
            : binStatusFilter.value === "all"
                ? "No matching bins found."
                : "No matching active bins found.";
        return;
    }

    pageBins.forEach(bin => {
        const binId = String(bin["Bin ID"]).trim().toUpperCase();
        const card = document.createElement("article");
        card.className = "qr-card";

        const heading = document.createElement("h3");
        heading.textContent = binId;

        const building = document.createElement("div");
        building.className = "qr-meta";
        building.textContent =
            bin["Building / Service Location"] || "Building not listed";

        const stream = document.createElement("div");
        stream.className = "qr-meta";
        stream.textContent =
            `${bin["Waste Stream"] || "Waste stream not listed"} · ` +
            `${bin["Container Size"] || "Size not listed"}`;

        const isActive = String(bin["Active"]).trim().toLowerCase() === "yes";
        const qrHolder = document.createElement("div");
        qrHolder.className = "qr-image";

        const caption = document.createElement("div");
        caption.className = "qr-meta";
        caption.textContent = isActive
            ? "Scan to open service form"
            : "Deactivated — QR scanning is disabled";

        const actions = document.createElement("div");
        actions.className = "bin-actions no-print";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.textContent = "Edit";
        editBtn.addEventListener("click", () => openEditBin(bin));
        actions.appendChild(editBtn);

        if (isActive) {
            const deactivateBtn = document.createElement("button");
            deactivateBtn.type = "button";
            deactivateBtn.className = "danger-button";
            deactivateBtn.textContent = "Deactivate";
            deactivateBtn.addEventListener("click", () => deactivateBin(bin));
            actions.appendChild(deactivateBtn);
        } else {
            const reactivateBtn = document.createElement("button");
            reactivateBtn.type = "button";
            reactivateBtn.textContent = "Reactivate";
            reactivateBtn.addEventListener("click", () => reactivateBin(bin));
            actions.appendChild(reactivateBtn);
        }

        card.append(heading, building, stream, qrHolder, caption, actions);
        qrGrid.appendChild(card);

        // Do not generate printable QR codes for deactivated bins.
        if (isActive) {
            try {
                new QRCode(qrHolder, {
                    text: makeBinUrl(binId),
                    width: 150,
                    height: 150,
                    correctLevel: QRCode.CorrectLevel.M
                });
            } catch (error) {
                caption.textContent = error.message;
            }
        }
    });

    const statusLabel = binStatusFilter.value === "inactive"
        ? "deactivated" : binStatusFilter.value === "all" ? "total" : "active";
    statusMessage.textContent =
        `Showing ${startIndex + 1}-${startIndex + pageBins.length} of ${filtered.length} matching bins ` +
        `(${allBins.length} bins in inventory; showing ${statusLabel}).`;
    renderPagination(totalPages, filtered.length);
}

function openEditBin(bin) {
    if (!bin._rowId) {
        alert("This bin is missing its Smartsheet row ID. Refresh the page and try again.");
        return;
    }

    editingRowId = bin._rowId;
    editError.textContent = "";

    editableFields.forEach(field => {
        const input = editForm.elements.namedItem(field);
        if (input) input.value = bin[field] ?? "";
    });

    editDialog.showModal();
}

async function deactivateBin(bin) {
    const binId = String(bin["Bin ID"] || "this bin");
    if (!bin._rowId) {
        alert("This bin is missing its Smartsheet row ID. Refresh the page and try again.");
        return;
    }

    const confirmed = confirm(
        `Deactivate ${binId}?\n\nIt will disappear from the active QR-code list and new QR scans will no longer find it. Existing service records will be preserved.`
    );
    if (!confirmed) return;

    try {
        const response = await authFetch(`/api/bins/${encodeURIComponent(bin._rowId)}`, {
            method: "DELETE"
        });
        const result = await readApiResponse(response);
        alert(result.message || `${binId} was deactivated.`);
        await loadBins();
    } catch (error) {
        console.error("Bin deactivation error:", error);
        alert(`Could not deactivate ${binId}: ${error.message}`);
    }
}


async function reactivateBin(bin) {
    const binId = String(bin["Bin ID"] || "this bin");
    if (!bin._rowId) {
        alert("This bin is missing its Smartsheet row ID. Refresh the page and try again.");
        return;
    }

    const confirmed = confirm(
        `Reactivate ${binId}?\n\nIt will return to the active QR-code list. Its existing service history will be preserved.`
    );
    if (!confirmed) return;

    try {
        const response = await authFetch(
            `/api/bins/${encodeURIComponent(bin._rowId)}/reactivate`,
            { method: "POST" }
        );
        const result = await readApiResponse(response);
        alert(result.message || `${binId} was reactivated.`);
        await loadBins();
    } catch (error) {
        console.error("Bin reactivation error:", error);
        alert(`Could not reactivate ${binId}: ${error.message}`);
    }
}

editForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!editingRowId) return;

    const updates = {};
    editableFields.forEach(field => {
        const input = editForm.elements.namedItem(field);
        updates[field] = input ? input.value.trim() : "";
    });

    saveBinBtn.disabled = true;
    saveBinBtn.textContent = "Saving...";
    editError.textContent = "";

    try {
        const response = await authFetch(`/api/bins/${encodeURIComponent(editingRowId)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updates)
        });
        const result = await readApiResponse(response);
        editDialog.close();
        alert(result.message || "Bin information updated.");
        await loadBins();
    } catch (error) {
        console.error("Bin update error:", error);
        editError.textContent = `Could not save changes: ${error.message}`;
    } finally {
        saveBinBtn.disabled = false;
        saveBinBtn.textContent = "Save Changes";
    }
});

document.getElementById("cancelEditBtn").addEventListener("click", () => {
    editDialog.close();
});

generateBtn.addEventListener("click", () => {
    currentPage = 1;
    renderQrCodes();
});
printBtn.addEventListener("click", () => window.print());
searchInput.addEventListener("input", () => {
    currentPage = 1;
    renderQrCodes();
});
binStatusFilter.addEventListener("change", () => {
    currentPage = 1;
    renderQrCodes();
});

loadBins();
