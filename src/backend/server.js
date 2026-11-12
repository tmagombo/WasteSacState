const express = require("express");
const path = require("path");
const smartsheet = require("smartsheet");
const app = express();
const PORT = 3000;
app.use(express.json());
require("dotenv").config({
    path: path.join(__dirname, ".env")
});

// Keep these paths consistent with the folder layout used by your current server.
const frontendDirectory = path.join(__dirname, "../frontend");
console.log("Server folder:", __dirname);
console.log("Frontend folder:", frontendDirectory);
console.log("Frontend folder exists:", fs.existsSync(frontendDirectory));

const smartsheetClient = smartsheet.createClient({
    accessToken: process.env.SMARTSHEET_ACCESS_TOKEN
});

const serviceRecordSheetId =
    process.env.SMARTSHEET_SERVICE_RECORD_ID;

const binInventorySheetId =
    process.env.SMARTSHEET_BIN_INVENTORY_ID;

app.get("/api/service-records-test", async (req, res) => {
    try {
        const sheet = await smartsheetClient.sheets.getSheet({
            id: serviceRecordSheetId
        });

        res.json({
            success: true,
            name: sheet.name,
            rows: sheet.rows.length,
            columns: sheet.columns.map(col => col.title)
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

app.get("/api/bin-inventory-test", async (req, res) => {
    try {
        const sheet = await smartsheetClient.sheets.getSheet({
            id: binInventorySheetId
        });

        res.json({
            success: true,
            name: sheet.name,
            rows: sheet.rows.length,
            columns: sheet.columns.map(col => col.title)
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
});

app.use("/data", express.static(
    path.join(__dirname, "../../data")
));

app.get("/api/bins/:id", async (req, res) => {
    try {
        const sheet = await smartsheetClient.sheets.getSheet({
            id: binInventorySheetId
        });

        const columns = {};

        sheet.columns.forEach(col => {
            columns[col.id] = col.title;
        });

        const requestedId = req.params.id.toUpperCase();

        let foundBin = null;

        for (const row of sheet.rows) {
            const record = {};

            row.cells.forEach(cell => {
                const columnName = columns[cell.columnId];
                record[columnName] = cell.value ?? "";
            });

            if (
                String(record["Bin ID"]).toUpperCase() === requestedId
            ) {
                foundBin = {
                    id: record["Bin ID"],
                    account: record["Account #"],
                    building: record["Building / Service Location"],
                    location: record["Exact Bin Location"],
                    wasteStream: record["Waste Stream"],
                    container: record["Container Size"],
                    pickupFrequency:
                        record["Current Pickup Frequency / Week"],
                    serviceDays:
                        record["Current Service Days"],
                    active: record["Active"]
                };

                break;
            }
        }

        if (!foundBin) {
            return res.status(404).json({
                error: "Bin not found"
            });
        }

        res.json(foundBin);

    } catch (error) {
        console.error("Bin lookup error:", error);

        res.status(500).json({
            error: "Could not load bin inventory"
        });
    }
});

app.get("/api/service-records", async (req, res) => {
    try {
        const sheet = await smartsheetClient.sheets.getSheet({
            id: serviceRecordSheetId
        });

        const columns = {};

        sheet.columns.forEach(col => {
            columns[col.id] = col.title;
        });

        const records = sheet.rows.map(row => {
            const record = {};

            row.cells.forEach(cell => {
                const columnName = columns[cell.columnId];

                if (columnName) {
                    record[columnName] = cell.value ?? "";
                }
            });

            return record;
        });

        res.json(records);

    } catch (error) {
        console.error("Service record read error:", error);

        res.status(500).json({
            success: false,
            message: "Could not load service records"
        });
    }
});

app.get("/api/bins", async (req, res) => {
    try {
        const sheet = await smartsheetClient.sheets.getSheet({
            id: binInventorySheetId
        });

        const columns = {};

        sheet.columns.forEach(col => {
            columns[col.id] = col.title;
        });

        const bins = sheet.rows.map(row => {
            const record = {};

            row.cells.forEach(cell => {
                const columnName = columns[cell.columnId];

                if (columnName) {
                    record[columnName] = cell.value ?? "";
                }
            });

            return record;
        });

        res.json(bins);

    } catch (error) {
        console.error("Bin inventory read error:", error);

        res.status(500).json({
            success: false,
            message: "Could not load bin inventory"
        });
    }
});

app.post("/api/service-records", async (req, res) => {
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

    console.log("New service record:");
    console.log(record);

    try {
        const sheet = await smartsheetClient.sheets.getSheet({
            id: serviceRecordSheetId
        });

        const columnIds = {};

        sheet.columns.forEach(column => {
            columnIds[column.title] = column.id;
        });

        const serviceId = Date.now();

        const newRow = {
            toBottom: true,
            cells: [
                {
                    columnId: columnIds["service_id"],
                    value: serviceId
                },
                {
                    columnId: columnIds["bin_id"],
                    value: record.bin_id
                },
                {
                    columnId: columnIds["driver"],
                    value: record.driver
                },
                {
                    columnId: columnIds["date"],
                    value: record.date
                },
                {
                    columnId: columnIds["time"],
                    value: record.time
                },
                {
                    columnId: columnIds["fullness"],
                    value: record.fullness
                },
                {
                    columnId: columnIds["contamination"],
                    value: record.contamination
                },
                {
                    columnId: columnIds["overflow"],
                    value: record.overflow
                },
                {
                    columnId: columnIds["service_completed"],
                    value: record.service_completed
                },
                {
                    columnId: columnIds["not_serviced_reason"],
                    value: record.not_serviced_reason || ""
                },
                {
                    columnId: columnIds["not_serviced_explanation"],
                    value: record.not_serviced_explanation || ""
                },
                {
                    columnId: columnIds["damaged"],
                    value: record.damaged
                },
                {
                    columnId: columnIds["comments"],
                    value: record.comments || ""
                }
            ]
        };

        await smartsheetClient.sheets.addRows({
            sheetId: serviceRecordSheetId,
            body: [newRow]
        });

        console.log("Record saved to Smartsheet");

        res.json({
            success: true,
            message: "Service record saved",
            service_id: serviceId
        });

    } catch (error) {
        console.error("Smartsheet save error:", error);

        res.status(500).json({
            success: false,
            message: "Could not save service record"
        });
    }

});

app.listen(PORT, () => {
    console.log(`WasteSacState running at http://localhost:${PORT}`);
});
