let allBins = [];

const baseUrlInput = document.getElementById("baseUrl");
const searchInput = document.getElementById("searchInput");
const qrGrid = document.getElementById("qrGrid");
const statusMessage = document.getElementById("status");

const defaultFormUrl = new URL("index.html", window.location.href);
defaultFormUrl.search = "";
defaultFormUrl.hash = "";
baseUrlInput.value = defaultFormUrl.href;

fetch("/data/bin-inventory.csv")
    .then(response => {
        if (!response.ok) throw new Error(`Inventory request failed (${response.status})`);
        return response.text();
    })
    .then(csvText => {
        const parsed = Papa.parse(csvText, {
            header: true,
            skipEmptyLines: true
        });

        allBins = parsed.data.filter(row =>
            row["Bin ID"] && String(row["Active"]).trim().toLowerCase() === "yes"
        );

        statusMessage.textContent = `Loaded ${allBins.length} active bins.`;
        renderQrCodes();
    })
    .catch(error => {
        console.error(error);
        statusMessage.textContent =
            "Could not load bin-inventory.csv. Make sure the server is running and the CSV is in the data folder.";
    });

function makeBinUrl(binId) {
    const rawBase = baseUrlInput.value.trim();
    if (!rawBase) throw new Error("Enter the service form URL first.");

    const url = new URL(rawBase);
    url.searchParams.set("bin", binId);
    return url.toString();
}

function renderQrCodes() {
    qrGrid.innerHTML = "";

    if (typeof QRCode === "undefined") {
        statusMessage.textContent = "The QR-code library did not load. Check your internet connection and refresh.";
        return;
    }

    const term = searchInput.value.trim().toLowerCase();
    const filtered = allBins.filter(bin => {
        const searchable = [
            bin["Bin ID"],
            bin["Building / Service Location"],
            bin["Exact Bin Location"],
            bin["Waste Stream"]
        ].join(" ").toLowerCase();
        return searchable.includes(term);
    });

    filtered.forEach(bin => {
        const binId = String(bin["Bin ID"]).trim().toUpperCase();
        const card = document.createElement("article");
        card.className = "qr-card";

        const heading = document.createElement("h3");
        heading.textContent = binId;

        const building = document.createElement("div");
        building.className = "qr-meta";
        building.textContent = bin["Building / Service Location"] || "Building not listed";

        const stream = document.createElement("div");
        stream.className = "qr-meta";
        stream.textContent = `${bin["Waste Stream"] || "Waste stream not listed"} · ${bin["Container Size"] || "Size not listed"}`;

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

    statusMessage.textContent = `Showing ${filtered.length} of ${allBins.length} active bins.`;
}

document.getElementById("generateBtn").addEventListener("click", renderQrCodes);
document.getElementById("printBtn").addEventListener("click", () => window.print());
searchInput.addEventListener("input", renderQrCodes);
