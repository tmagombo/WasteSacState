const express = require("express");
const path = require("path");
require("dotenv").config();
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "100kb" }));

// Keep these paths consistent with the folder layout used by your current server.
const frontendDirectory = path.join(__dirname, "../frontend");
console.log("Server folder:", __dirname);
console.log("Frontend folder:", frontendDirectory);
console.log("Frontend folder exists:", fs.existsSync(frontendDirectory));

if (fs.existsSync(frontendDirectory)) {
    console.log("Files inside frontend:", fs.readdirSync(frontendDirectory));
}
const dataDirectory = path.join(__dirname, "../../data");
const inventoryFile = path.join(dataDirectory, "bin-inventory.csv");
const serviceFile = path.join(dataDirectory, "sample-service-records.csv");

app.use(express.static(frontendDirectory));
app.use("/data", express.static(dataDirectory));

// Small CSV parser that supports quoted values and commas inside quotes.
function parseCsvLine(line) {
    const values = [];
    let value = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];

        if (char === '"' && inQuotes && line[i + 1] === '"') {
            value += '"';
            i++;
        } else if (char === '"') {
            inQuotes = !inQuotes;
        } else if (char === "," && !inQuotes) {
            values.push(value);
            value = "";
        } else {
            value += char;
        }
    }

    values.push(value);
    return values;
}

function loadBins() {
    if (!fs.existsSync(inventoryFile)) {
        console.error("Bin inventory CSV not found:", inventoryFile);
        return [];
    }

    const lines = fs.readFileSync(inventoryFile, "utf8")
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/)
        .filter(line => line.trim() !== "");

    if (lines.length < 2) return [];

    const headers = parseCsvLine(lines[0]).map(header => header.trim());
    return lines.slice(1).map(line => {
        const values = parseCsvLine(line);
        const row = {};
        headers.forEach((header, index) => {
            row[header] = values[index] ?? "";
        });

        return {
            id: String(row["Bin ID"] || "").trim().toUpperCase(),
            account: row["Account #"],
            building: row["Building / Service Location"],
            location: row["Exact Bin Location"],
            wasteStream: row["Waste Stream"],
            container: row["Container Size"],
            pickupFrequency: row["Current Pickup Frequency / Week"],
            serviceDays: row["Current Service Days"],
            active: row["Active"]
        };
    }).filter(bin => bin.id);
}

let bins = loadBins();
console.log(`Loaded ${bins.length} bins from inventory.`);

app.get("/api/bins/:id", (req, res) => {
    const requestedId = String(req.params.id || "").trim().toUpperCase();
    const bin = bins.find(item => item.id === requestedId);

    if (!bin) {
        return res.status(404).json({ error: "Bin not found" });
    }

    res.json(bin);
});

function csvEscape(value) {
    return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

console.log("CSV file being used:", serviceFile);

app.post("/api/service-records", (req, res) => {
    const record = req.body;

    if (!record || typeof record !== "object" || Array.isArray(record)) {
        return res.status(400).json({ success: false, message: "Invalid form data." });
    }

    const binId = String(record.bin_id || "").trim().toUpperCase();
    const bin = bins.find(item => item.id === binId);
    if (!bin) {
        return res.status(400).json({ success: false, message: "Please select a valid bin." });
    }

    if (typeof record.driver !== "string" || record.driver.trim() === "") {
        return res.status(400).json({ success: false, message: "Please enter a valid driver name." });
    }

    if (![0, 25, 50, 75, 100].includes(Number(record.fullness))) {
        return res.status(400).json({ success: false, message: "Please select a valid fullness." });
    }

    for (const field of ["contamination", "overflow", "damaged"]) {
        if (record[field] !== "Yes" && record[field] !== "No") {
            return res.status(400).json({
                success: false,
                message: `Please select Yes or No for ${field}.`
            });
        }
    }

    if (record.service_completed !== "Yes" && record.service_completed !== "No") {
        return res.status(400).json({
            success: false,
            message: "Please select whether the service was completed."
        });
    }

    if (record.service_completed === "No") {
        if (!["overflowing", "blocked", "locked", "contaminated", "other"]
            .includes(record.not_serviced_reason)) {
            return res.status(400).json({
                success: false,
                message: "Please select a valid reason for incomplete service."
            });
        }

        if (record.not_serviced_reason === "other" &&
            (typeof record.not_serviced_explanation !== "string" ||
                record.not_serviced_explanation.trim() === "")) {
            return res.status(400).json({
                success: false,
                message: "Please explain why the service was not completed."
            });
        }
    }

    if (record.comments !== undefined && typeof record.comments !== "string") {
        return res.status(400).json({ success: false, message: "Comments must be text." });
    }

    if (!fs.existsSync(serviceFile)) {
        return res.status(500).json({
            success: false,
            message: "The service-record CSV file could not be found."
        });
    }

    // Match the existing CSV header order:
    // service_id,bin_id,driver,date,time,fullness,contamination,overflow,
    // service_completed,damaged,comments,not_serviced_reason,not_serviced_explanation
    const row = [
        record.service_id || Date.now(),
        binId,
        record.driver.trim(),
        record.date || new Date().toISOString().slice(0, 10),
        record.time || new Date().toTimeString().slice(0, 5),
        Number(record.fullness),
        record.contamination,
        record.overflow,
        record.service_completed,
        record.damaged,
        record.comments || "",
        record.service_completed === "No" ? record.not_serviced_reason : "",
        record.service_completed === "No" ? (record.not_serviced_explanation || "") : ""
    ].map(csvEscape).join(",") + "\n";

    fs.appendFile(serviceFile, row, "utf8", err => {
        if (err) {
            console.error("Error saving record:", err);
            return res.status(500).json({
                success: false,
                message: "Could not save service record."
            });
        }

        console.log(`Service record saved for ${binId}.`);
        res.json({ success: true, message: "Service record saved." });
    });
});

app.listen(PORT, () => {
    console.log(`WasteSacState running at http://localhost:${PORT}`);
});
