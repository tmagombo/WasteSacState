const express = require("express");
const path = require("path");
const smartsheet = require("smartsheet");
const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.json());
require("dotenv").config({
    path: path.join(__dirname, ".env")
});

// Serve frontend files
app.use(express.static(path.join(__dirname, "../frontend")));

const smartsheetClient = smartsheet.createClient({
    accessToken: process.env.SMARTSHEET_ACCESS_TOKEN
});

// Update cells on an existing Smartsheet row using the Smartsheet REST API.
// The installed Node SDK in this project does not expose sheets.updateRows().
async function updateSmartsheetRow(rowId, cells) {
    const response = await fetch(
        `https://api.smartsheet.com/2.0/sheets/${binInventorySheetId}/rows`,
        {
            method: "PUT",
            headers: {
                "Authorization": `Bearer ${process.env.SMARTSHEET_ACCESS_TOKEN}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify([{ id: rowId, cells }])
        }
    );

    const responseText = await response.text();

    if (!response.ok) {
        let details = responseText;
        try {
            const parsed = JSON.parse(responseText);
            details = parsed.message || parsed.errorCode || responseText;
        } catch (_) {
            // Keep the original response text if it isn't JSON.
        }
        throw new Error(`Smartsheet update failed (${response.status}): ${details}`);
    }

    return responseText ? JSON.parse(responseText) : null;
}

const serviceRecordSheetId =
    process.env.SMARTSHEET_SERVICE_RECORD_ID;

const binInventorySheetId =
    process.env.SMARTSHEET_BIN_INVENTORY_ID;

// ---------------------------------------------------------------
// Login (Supabase). Accounts and roles live in Supabase; each
// account's role ("admin" or "driver") is in its app_metadata,
// which only admins can change.
// ---------------------------------------------------------------
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;

// The login page and auth.js need these to talk to Supabase.
// Both are meant to be public, so this is safe to share.
app.get("/api/auth-config", (req, res) => {
    res.json({ url: SUPABASE_URL, publishableKey: SUPABASE_PUBLISHABLE_KEY });
});

// Only lets the request through if it comes from a logged-in account
// with one of the given roles. Pages send their login token in the
// Authorization header (auth.js adds it), and Supabase tells us whose it is.
function requireRole(...roles) {
    return async (req, res, next) => {
        const token = (req.get("Authorization") || "").replace(/^Bearer\s+/i, "");
        if (!token) {
            return res.status(401).json({ success: false, message: "Please log in." });
        }

        try {
            const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
                headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` }
            });
            if (!response.ok) {
                return res.status(401).json({
                    success: false,
                    message: "Your login has expired. Please log in again."
                });
            }

            const user = await response.json();
            const role = user.app_metadata?.role;
            if (!roles.includes(role)) {
                return res.status(403).json({
                    success: false,
                    message: "Your account doesn't have access to this."
                });
            }

            req.user = {
                email: user.email,
                role,
                // Name shown in the Driver column: full_name in the account's
                // app_metadata (next to role, so only admins can change it),
                // otherwise the account's email is used
                name: user.app_metadata?.full_name || user.email
            };
            next();
        } catch (error) {
            console.error("Login check failed:", error);
            res.status(503).json({
                success: false,
                message: "Could not check your login. Please try again."
            });
        }
    };
}

app.get("/api/service-records-test", requireRole("admin"), async (req, res) => {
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

app.get("/api/bin-inventory-test", requireRole("admin"), async (req, res) => {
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

app.use("/data", requireRole("admin"), express.static(
    path.join(__dirname, "../../data")
));

// Drivers look up the bin they scanned; admins can too
app.get("/api/bins/:id", requireRole("driver", "admin"), async (req, res) => {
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
                String(record["Bin ID"]).trim().toUpperCase() === requestedId &&
                String(record["Active"]).trim().toLowerCase() === "yes"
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

// Every record and the whole inventory: admins only
app.get("/api/service-records", requireRole("admin"), async (req, res) => {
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

app.get("/api/bins", requireRole("admin"), async (req, res) => {
    try {
        const sheet = await smartsheetClient.sheets.getSheet({
            id: binInventorySheetId
        });

        const columns = {};

        sheet.columns.forEach(col => {
            columns[col.id] = col.title;
        });

        const bins = sheet.rows.map(row => {
            const record = { _rowId: row.id };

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


// ---------------------------------------------------------------
// Bin inventory editing (admins only)
// Editing updates the existing Smartsheet row.
// Deleting a bin is a soft-delete: Active is set to "No" so history
// and service records remain intact.
// ---------------------------------------------------------------
const editableBinFields = [
    "Bin ID",
    "Account #",
    "Building / Service Location",
    "Exact Bin Location",
    "Waste Stream",
    "Container Size",
    "Current Pickup Frequency / Week",
    "Current Service Days"
];

app.put("/api/bins/:rowId", requireRole("admin"), async (req, res) => {
    try {
        const rowId = Number(req.params.rowId);
        if (!Number.isSafeInteger(rowId) || rowId <= 0) {
            return res.status(400).json({ success: false, message: "Invalid bin row ID." });
        }

        const updates = req.body;
        if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
            return res.status(400).json({ success: false, message: "Invalid bin information." });
        }

        const sheet = await smartsheetClient.sheets.getSheet({ id: binInventorySheetId });
        const columnIds = {};
        sheet.columns.forEach(column => {
            columnIds[column.title] = column.id;
        });

        const cells = [];
        for (const field of editableBinFields) {
            if (Object.prototype.hasOwnProperty.call(updates, field)) {
                if (updates[field] !== null && typeof updates[field] === "object") {
                    return res.status(400).json({
                        success: false,
                        message: `Invalid value for ${field}.`
                    });
                }
                if (!columnIds[field]) {
                    return res.status(500).json({
                        success: false,
                        message: `The Smartsheet column "${field}" was not found.`
                    });
                }
                cells.push({
                    columnId: columnIds[field],
                    value: String(updates[field] ?? "").trim()
                });
            }
        }

        if (cells.length === 0) {
            return res.status(400).json({ success: false, message: "No editable bin fields were provided." });
        }

        await updateSmartsheetRow(rowId, cells);

        res.json({ success: true, message: "Bin information updated." });
    } catch (error) {
        console.error("Bin update error:", error);
        res.status(500).json({
            success: false,
            message: error.message || "Could not update bin information."
        });
    }
});

app.delete("/api/bins/:rowId", requireRole("admin"), async (req, res) => {
    try {
        const rowId = Number(req.params.rowId);
        if (!Number.isSafeInteger(rowId) || rowId <= 0) {
            return res.status(400).json({ success: false, message: "Invalid bin row ID." });
        }

        const sheet = await smartsheetClient.sheets.getSheet({ id: binInventorySheetId });
        const activeColumn = sheet.columns.find(column => column.title === "Active");

        if (!activeColumn) {
            return res.status(500).json({
                success: false,
                message: 'The Smartsheet column "Active" was not found.'
            });
        }

        const rowExists = sheet.rows.some(row => Number(row.id) === rowId);
        if (!rowExists) {
            return res.status(404).json({ success: false, message: "Bin not found." });
        }

        await updateSmartsheetRow(rowId, [
            { columnId: activeColumn.id, value: "No" }
        ]);

        res.json({ success: true, message: "Bin deactivated. Existing records were preserved." });
    } catch (error) {
        console.error("Bin deactivation error:", error);
        res.status(500).json({
            success: false,
            message: error.message || "Could not deactivate bin."
        });
    }
});

// Reactivate a previously deactivated bin (admins only).
// This changes only the Active cell; the original row and service history remain.
app.post("/api/bins/:rowId/reactivate", requireRole("admin"), async (req, res) => {
    try {
        const rowId = Number(req.params.rowId);
        if (!Number.isSafeInteger(rowId) || rowId <= 0) {
            return res.status(400).json({ success: false, message: "Invalid bin row ID." });
        }

        const sheet = await smartsheetClient.sheets.getSheet({ id: binInventorySheetId });
        const activeColumn = sheet.columns.find(column => column.title === "Active");

        if (!activeColumn) {
            return res.status(500).json({
                success: false,
                message: 'The Smartsheet column "Active" was not found.'
            });
        }

        const rowExists = sheet.rows.some(row => Number(row.id) === rowId);
        if (!rowExists) {
            return res.status(404).json({ success: false, message: "Bin not found." });
        }

        await updateSmartsheetRow(rowId, [
            { columnId: activeColumn.id, value: "Yes" }
        ]);

        res.json({ success: true, message: "Bin reactivated. Existing service records were preserved." });
    } catch (error) {
        console.error("Bin reactivation error:", error);
        res.status(500).json({
            success: false,
            message: error.message || "Could not reactivate bin."
        });
    }
});

// Drivers submit the form; admins can too
app.post("/api/service-records", requireRole("driver", "admin"), async (req, res) => {
    const record = req.body;

    if (!record || typeof record !== "object" || Array.isArray(record)) {
        return res.status(400).json({
            success: false,
            message: "Invalid form data."
        });
    }

    // The driver is whoever is logged in, not whatever was typed in the form
    record.driver = req.user.name;

    if (typeof record.driver !== "string" || record.driver.trim() === "") {
        return res.status(400).json({
            success: false,
            message: "Please enter a valid driver name."
        });
    }

    if (![0, 25, 50, 75, 100].includes(record.fullness)) {
        return res.status(400).json({
            success: false,
            message: "Please select a valid fullness."
        });
    }

    if (record.contamination !== "Yes" && record.contamination !== "No") {
        return res.status(400).json({
            success: false,
            message: "Please select Yes or No for contamination."
        });
    }
    if (record.overflow !== "Yes" && record.overflow !== "No") {
        return res.status(400).json({
            success: false,
            message: "Please select Yes or No for overflow."
        });
    }

    if (record.service_completed !== "Yes" && record.service_completed !== "No") {
        return res.status(400).json({
            success: false,
            message: "Please select whether the service was completed."
        });
    }

    if (record.damaged !== "Yes" && record.damaged !== "No") {
        return res.status(400).json({
            success: false,
            message: "Please select Yes or No for damage."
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

        if (record.not_serviced_reason === "other") {
            if (typeof record.not_serviced_explanation !== "string" ||
                record.not_serviced_explanation.trim() === "") {
                return res.status(400).json({
                    success: false,
                    message: "Please explain why the service was not completed."
                });
            }
        }
    }

    if (record.comments !== undefined && typeof record.comments !== "string") {
        return res.status(400).json({
            success: false,
            message: "Comments must be text."
        });
    }

    // Photo: required on every record. It must look like the path uploadPhoto()
    // makes ("BIN0007/2026-12-03-1764806400000.jpg") and be in this bin's folder,
    // so nothing else (like a link to another website) ends up in the photo column.
    const photoPattern = /^[A-Za-z0-9_-]+\/\d{4}-\d{2}-\d{2}-\d+\.jpg$/;
    if (typeof record.photo !== "string" ||
        !photoPattern.test(record.photo) ||
        !record.photo.startsWith(`${record.bin_id}/`)) {
        return res.status(400).json({
            success: false,
            message: "Please add a photo of the bin."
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
                },
                {
                    columnId: columnIds["photo"],
                    value: record.photo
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