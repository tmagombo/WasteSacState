const scanButton = document.getElementById("scanQrBtn");
const stopButton = document.getElementById("stopScannerBtn");
const scannerContainer = document.getElementById("qrScannerContainer");
const binInput = document.getElementById("binIdInput");
const lookupButton = document.getElementById("lookupBtn");
const qrLookupMessage = document.getElementById("lookupMessage");
let qrScanner = null;
let scannerRunning = false;
let scanLocked = false;

function getBinIdFromQr(decodedText) {
    const scannedText = String(decodedText || "").trim();

    if (!scannedText) {
        return "";
    }

    try {
        const scannedUrl = new URL(scannedText, window.location.origin);
        const binFromUrl = scannedUrl.searchParams.get("bin");

        if (binFromUrl) {
            return binFromUrl.trim().toUpperCase();
        }

        // Do not treat an entire web address as a Bin ID.
        // IMPORTANT: This regular expression must contain the escaped slashes shown here.
        if (/^https?:\/\//i.test(scannedText)) {
            return "";
        }
    } catch (error) {
        // It is not a URL; treat the scanned value as a plain Bin ID.
    }

    return scannedText.toUpperCase();
}

async function stopQrScanner() {
    scannerRunning = false;

    const scannerToStop = qrScanner;
    qrScanner = null;

    if (scannerToStop) {
        try {
            await scannerToStop.stop();
        } catch (error) {
            console.warn("QR scanner stop notice:", error);
        }

        try {
            scannerToStop.clear();
        } catch (error) {
            console.warn("QR scanner cleanup notice:", error);
        }
    }

    scannerContainer.hidden = true;
    scanButton.disabled = false;
}

async function startQrScanner() {
    if (typeof Html5Qrcode === "undefined") {
        qrLookupMessage.textContent =
            "The QR scanner library did not load. Refresh the page and try again.";
        console.error("Html5Qrcode is undefined. Check the html5-qrcode script URL and browser Network tab.");
        return;
    }

    if (scannerRunning) {
        return;
    }

    scanLocked = false;
    scannerContainer.hidden = false;
    scanButton.disabled = true;
    qrLookupMessage.textContent = "Starting camera...";

    qrScanner = new Html5Qrcode("qr-reader");

    try {
        await qrScanner.start(
            { facingMode: "environment" },
            {
                fps: 10,
                qrbox: { width: 250, height: 250 }
            },
            async (decodedText) => {
                if (!scannerRunning || scanLocked) {
                    return;
                }

                scanLocked = true;

                const binId = getBinIdFromQr(decodedText);

                await stopQrScanner();

                if (!binId) {
                    qrLookupMessage.textContent =
                        "The QR code did not contain a valid Bin ID.";
                    return;
                }

                binInput.value = binId;
                qrLookupMessage.textContent =
                    `QR code scanned: ${binId}. Loading bin information...`;

                // Reuse the existing Driver Form lookup function.
                lookupButton.click();
            },
            () => {
                // Ignore individual frame decode failures while scanning.
            }
        );

        scannerRunning = true;
        qrLookupMessage.textContent =
            "Camera ready. Point it at the bin's QR code.";
    } catch (error) {
        console.error("Could not start QR scanner:", error);

        scannerRunning = false;

        try {
            if (qrScanner) {
                await qrScanner.clear();
            }
        } catch (cleanupError) {
            console.warn("QR scanner startup cleanup notice:", cleanupError);
        }

        qrScanner = null;
        scannerContainer.hidden = true;
        scanButton.disabled = false;

        qrLookupMessage.textContent =
            "Could not access the camera. Check camera permission and make sure the page is using HTTPS or localhost.";
    }
}

if (!scanButton || !stopButton || !scannerContainer || !binInput || !lookupButton || !qrLookupMessage) {
    console.error("QR scanner setup failed: one or more required HTML elements are missing.");
} else {
    scanButton.addEventListener("click", startQrScanner);

    stopButton.addEventListener("click", async () => {
        await stopQrScanner();
        qrLookupMessage.textContent = "Camera closed.";
    });
}
