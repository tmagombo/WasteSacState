const express = require("express");
const path = require("path");
require("dotenv").config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Serve frontend files
app.use(express.static(path.join(__dirname, "../frontend")));

app.use("/data", express.static(
    path.join(__dirname, "../../data")
));

// Temporary bin data
const bins = [
    {
        id: "BIN001",
        building: "Library",
        location: "1st Floor East",
        wasteStream: "Recycling",
        container: "32 Gallon Indoor Bin"
    },
    {
        id: "BIN002",
        building: "Library",
        location: "1st Floor East",
        wasteStream: "Trash",
        container: "32 Gallon Indoor Bin"
    },
    {
        id: "BIN003",
        building: "University Union",
        location: "Food Court",
        wasteStream: "Compost",
        container: "64 Gallon Rolling Bin"
    }
];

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

app.post("/api/service-records", (req, res) => {
    console.log("New service record:");
    console.log(req.body);

    res.json({
        success: true,
        message: "Service record submitted"
    });
});

app.listen(PORT, () => {
    console.log(`WasteSacState running at http://localhost:${PORT}`);
});