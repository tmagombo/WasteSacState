let allBins = [];
let currentPage = 1;
const PAGE_SIZE = 20;

const baseUrlInput = document.getElementById("baseUrl");
const searchInput = document.getElementById("searchInput");
const qrGrid = document.getElementById("qrGrid");
const statusMessage = document.getElementById("status");
const generateBtn = document.getElementById("generateBtn");
const printBtn = document.getElementById("printBtn");

// Create pagination controls automatically so qr-codes.html does not
// need additional HTML elements.
const pagination = document.createElement("div");
pagination.id = "qrPagination";
pagination.style.display = "flex";
pagination.style.alignItems = "center";
pagination.style.justifyContent = "center";
pagination.style.gap = "12px";
pagination.style.flexWrap = "wrap";
pagination.style.margin = "20px 0";
qrGrid.insertAdjacentElement("afterend", pagination);

const defaultFormUrl = new URL("index.html", window.location.href);
defaultFormUrl.search = "";
defaultFormUrl.hash = "";
baseUrlInput.value = defaultFormUrl.href;

fetch("/api/bins")
    .then(async response => {
        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.error ||
                data.message ||
                `Inventory request failed (${response.status})`
            );
        }

        return data;
    })
    .then(data => {
        if (!Array.isArray(data)) {
            throw new Error("The bin inventory API did not return a list of bins.");
        }

        allBins = data.filter(row =>
            row["Bin ID"] &&
            String(row["Active"]).trim().toLowerCase() === "yes"
        );

        currentPage = 1;
        renderQrCodes();
    })
    .catch(error => {
        console.error("Bin inventory load error:", error);
        qrGrid.innerHTML = "";
        pagination.innerHTML = "";
        statusMessage.textContent =
            `Could not load bin inventory: ${error.message}`;
    });

function makeBinUrl(binId) {
    const rawBase = baseUrlInput.value.trim();
    if (!rawBase) throw new Error("Enter the service form URL first.");

    const url = new URL(rawBase);
    url.searchParams.set("bin", binId);
    return url.toString();
}

function getFilteredBins() {
    const term = searchInput.value.trim().toLowerCase();

    return allBins.filter(bin => {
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

    // Keep the current page valid if a search reduces the number of results.
    currentPage = Math.min(Math.max(currentPage, 1), totalPages);

    const startIndex = (currentPage - 1) * PAGE_SIZE;
    const pageBins = filtered.slice(startIndex, startIndex + PAGE_SIZE);

    if (pageBins.length === 0) {
        statusMessage.textContent = "No matching bins found.";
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

        const qrHolder = document.createElement("div");
        qrHolder.className = "qr-image";

        const caption = document.createElement("div");
        caption.className = "qr-meta";
        caption.textContent = "Scan to open service form";

        card.append(heading, building, stream, qrHolder, caption);
        qrGrid.appendChild(card);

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
    });

    const firstShown = startIndex + 1;
    const lastShown = startIndex + pageBins.length;

    statusMessage.textContent =
        `Showing ${firstShown}-${lastShown} of ${filtered.length} matching bins ` +
        `(${allBins.length} active bins total).`;

    renderPagination(totalPages, filtered.length);
}

generateBtn.addEventListener("click", () => {
    currentPage = 1;
    renderQrCodes();
});

printBtn.addEventListener("click", () => window.print());

searchInput.addEventListener("input", () => {
    currentPage = 1;
    renderQrCodes();
});