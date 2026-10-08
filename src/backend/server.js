const express = require("express");
const path = require("path");
require("dotenv").config();
const fs = require("fs");
const app = express();
const PORT = 3000;

app.use(express.json());

// Serve frontend files
app.use(express.static(path.join(__dirname, "../frontend")));

app.use("/data", express.static(
    path.join(__dirname, "../../data")
));

app.get("/api/bins/:id", (req, res) => {
    const bin = bins.find(
        b => b.id === req.params.id.toUpperCase()
    );

    if (!bin) {
        return res.status(404).json({
            error: "Bin not found"
        });
    }

    res.json(bin);
});

const serviceFile = path.join(
    __dirname,
    "../../data/sample-service-records.csv"
);

app.post("/api/service-records", (req, res) => {
    const record = req.body;

    console.log("New service record:");
    console.log(record);

    const row = [
        record.service_id,
        record.bin_id,
        record.driver,
        record.date,
        record.time,
        record.fullness,
        record.contamination,
        record.overflow,
        record.service_completed,
        record.not_serviced_reason,
        record.not_serviced_explanation,
        record.damaged,
        record.comments
    ]
        .map(value => `"${String(value ?? "").replace(/"/g, '""')}"`)
        .join(",") + "\n";

    fs.appendFile(serviceFile, row, (err) => {
        if (err) {
            console.error("Error saving record:", err);

            return res.status(500).json({
                success: false,
                message: "Could not save service record"
            });
        }

        console.log("Record saved to CSV");

        res.json({
            success: true,
            message: "Service record saved"
        });
    });
});

app.listen(PORT, () => {
    console.log(`WasteSacState running at http://localhost:${PORT}`);
});