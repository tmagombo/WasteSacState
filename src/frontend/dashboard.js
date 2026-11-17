let bins = [];
let serviceRecords = [];
let dashboardReady = false;
const streamFilter = document.getElementById("streamFilter");
const tableSearch = document.getElementById("tableSearch");
const tableSort = document.getElementById("tableSort");
const recordsOnly = document.getElementById("recordsOnly");
const backToCampus = document.getElementById("backToCampus");
const dashboardControls = [streamFilter, tableSearch, tableSort, recordsOnly,
    backToCampus, document.getElementById("buildingFilter"), document.getElementById("dateRangeFilter")];
function setControlsDisabled(disabled) {
    dashboardControls.forEach(control => { control.disabled = disabled; });
}
function resetTableControls() {
    const buildingView = buildingFilter.value !== "";
    tableSearch.value = "";
    tableSearch.placeholder = buildingView ? "Search bin IDs or locations" : "Search buildings";
    tableSort.replaceChildren(
        new Option(buildingView ? "Bin ID: low to high" : "Building: A–Z", "asc"),
        new Option(buildingView ? "Bin ID: high to low" : "Building: Z–A", "desc"),
        new Option("Most incomplete services", "incomplete")
    );
    backToCampus.hidden = !buildingView;
}
function selectBuilding(building) {
    buildingFilter.value = building;
    resetTableControls();
    updateSummary();
}
function filterAndSortRows(rows, key) {
    const query = tableSearch.value.trim().toLowerCase();
    return rows.filter(item =>
        (!recordsOnly.checked || item.records.length > 0) &&
        `${item[key]} ${item.location || ""}`.toLowerCase().includes(query)
    ).sort((a, b) => {
        const natural = a[key].localeCompare(b[key], undefined, { numeric: true });
        if (tableSort.value === "incomplete") {
            return b.records.filter(isIncomplete).length - a.records.filter(isIncomplete).length || natural;
        }
        return tableSort.value === "desc" ? -natural : natural;
    });
}
function showTableResults(shown, total, columns) {
    document.getElementById("tableResults").textContent = `Showing ${shown} of ${total} ${buildingFilter.value ? "bins" : "buildings"}.`;
    if (shown === 0) {
        const row = document.createElement("tr");
        addCell(row, "No matches. Try changing the filters, search, or records-only option.").colSpan = columns;
        document.getElementById("overviewTableBody").appendChild(row);
    }
}

const buildingFilter = document.getElementById("buildingFilter")
const dateRangeFilter = document.getElementById("dateRangeFilter");
const dashboardMessage = document.getElementById("dashboardMessage")

// Read the existing backend's Smartsheet-backed JSON endpoints.
async function loadData(url) {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error(`Could not load ${url}: ${response.status}`);
    const rows = await response.json();
    if (!Array.isArray(rows)) throw new Error("Expected a list of records");
    return rows;
}

//add one option for each building
function populateBuildings() {
    const buildings = [...new Set(
        bins.map(bin => bin.building).filter(Boolean)
    )].sort((a,b) => a.localeCompare(b));

    buildingFilter.replaceChildren(new Option("WHOLE CAMPUS", ""));

    for (const building of buildings) {
        buildingFilter.add(new Option(building, building));
    }
}

//load dashboard
async function loadDashboard() {
    dashboardMessage.textContent = "Loading dashboard data...";
    dashboardReady = false;
    setControlsDisabled(true);

    try {
        const [binRows, serviceRows] = await Promise.all([
            loadData("/api/bins"),
            loadData("/api/service-records")
        ]);

        bins = binRows.map(row => ({
            id: String(row["Bin ID"] ?? "").trim().toUpperCase(),
            building: String(row["Building / Service Location"] ?? "").trim(),
            location: String(row["Exact Bin Location"] ?? row["Bin Location"] ?? "").trim(),
            wasteStream: String(row["Waste Stream"] ?? "").trim(),
            container: String(row["Container Size"] ?? "").trim(),
            active: String(row["Active"] ?? "").trim().toLowerCase() === "yes"
        }));

        serviceRecords = serviceRows;
        populateBuildings();

        dashboardMessage.textContent = `Loaded ${bins.length} bins and ${serviceRecords.length} service records.`;

        const streams = [...new Set(bins.map(bin => bin.wasteStream).filter(Boolean))]
            .sort((a, b) => a.localeCompare(b));
        streamFilter.replaceChildren(new Option("All streams", ""));
        streams.forEach(stream => streamFilter.add(new Option(stream, stream)));
        resetTableControls();
        dashboardReady = true;
        setControlsDisabled(false);
        updateSummary();
    }

    catch (error) {
        console.error("Dashboard loading failed:", error);

        dashboardMessage.textContent = "Could not load dashboard data. Check the browser console for details";

    }
}

// Match service records to the exact IDs in the inventory.
function getRecordBinId(record) {
    return String(record.bin_id ?? "").trim().toUpperCase();
}

function isIncomplete(record) {
    return String(record.service_completed ?? "")
        .trim().toLowerCase() === "no";
}

function getAverageFullness(records) {
    const values = records
        .map(record => String(record.fullness ?? "").trim())
        .filter(value => value !== "")
        .map(Number)
        .filter(value =>
            Number.isFinite(value) && value >= 0 && value <= 100
        );

    if (values.length === 0) {
        return "No data";
    }

    const total = values.reduce((sum, value) => sum + value, 0);
    return `${Math.round(total / values.length)}%`;
}

// Add text safely to a table cell.
function addCell(row, text) {
    const cell = document.createElement("td");
    cell.textContent = text;
    row.appendChild(cell);
    return cell;
}

function setTableHeaders(labels) {
    const head = document.getElementById("overviewTableHead");
    const row = document.createElement("tr");

    for (const label of labels) {
        const cell = document.createElement("th");
        cell.scope = "col";
        cell.textContent = label;
        row.appendChild(cell);
    }

    head.replaceChildren(row);
}

function getRecordDate(record) {
    const date = String(record.date ?? "").trim();
    const time = String(record.time ?? "").trim() || "00:00";

    return new Date(`${date}T${time}`);
}

function getLastCompleted(binId) {
    // Use all loaded history, regardless of the date filter.
    const dates = serviceRecords
        .filter(record =>
            getRecordBinId(record) === binId &&
            String(record.service_completed ?? "")
                .trim().toLowerCase() === "yes"
        )
        .map(getRecordDate)
        .filter(date => Number.isFinite(date.getTime()));

    if (dates.length === 0) {
        return "No completed service recorded";
    }

    const latest = new Date(
        Math.max(...dates.map(date => date.getTime()))
    );

    return latest.toLocaleString([], {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit"
    });
}

function addIncompleteDetails(cell, records) {
    const incompleteRecords = records.filter(isIncomplete);

    if (incompleteRecords.length === 0) {
        cell.textContent = "0";
        return;
    }

    // Native HTML details provides an expandable section.
    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent =
        `${incompleteRecords.length} — View details`;

    details.appendChild(summary);

    for (const record of incompleteRecords) {
        const entry = document.createElement("p");

        const date = String(record.date ?? "").trim();
        const time = String(record.time ?? "").trim();
        const reason = String(record.not_serviced_reason ?? "")
            .trim() || "Reason not recorded";
        const explanation = String(
            record.not_serviced_explanation ?? ""
        ).trim();

        entry.textContent =
            `${date} ${time} — ${reason}` +
            (explanation ? `: ${explanation}` : "");

        details.appendChild(entry);
    }

    cell.appendChild(details);
}

function updateOverviewTable(matchingBins, matchingRecords) {
    const selectedBuilding = buildingFilter.value;
    const title = document.getElementById("tableTitle");
    const body = document.getElementById("overviewTableBody");
    const message = document.getElementById("tableMessage");

    // Remove the previous rows before rebuilding the table.
    body.replaceChildren();

    if (selectedBuilding === "") {
        title.textContent = "Buildings on Campus";

        setTableHeaders([
            "Building",
            "Bins",
            "Average Fullness",
            "Incomplete Services",
            "Details"
        ]);

        const buildings = [...new Set(matchingBins.map(bin => bin.building).filter(Boolean))];
        const entries = buildings.map(building => {
            const buildingBins = matchingBins.filter(bin => bin.building === building);
            const ids = new Set(buildingBins.map(bin => bin.id));
            return { building, bins: buildingBins, records: matchingRecords.filter(record => ids.has(getRecordBinId(record))) };
        });
        const visible = filterAndSortRows(entries, "building");
        for (const entry of visible) {
            const building = entry.building;
            const buildingBins = entry.bins;
            const buildingRecords = entry.records;

            const row = document.createElement("tr");

            addCell(row, building);
            addCell(row, buildingBins.length);
            addCell(row, getAverageFullness(buildingRecords));
            addCell(
                row,
                buildingRecords.filter(isIncomplete).length
            );

            const actionCell = addCell(row, "");
            const button = document.createElement("button");

            button.type = "button";
            button.textContent = "View bins";
            button.setAttribute(
                "aria-label", `View bins at ${building}`
            );

            button.addEventListener("click", () => {
                selectBuilding(building);
            });

            actionCell.appendChild(button);
            body.appendChild(row);
        }

        showTableResults(visible.length, entries.length, 5);
        // Explain any difference between campus and building totals.
        const attributedIds = new Set(
            bins.filter(bin => bin.building).map(bin => bin.id)
        );

        const unmatchedCount = matchingRecords.filter(record =>
            !attributedIds.has(getRecordBinId(record))
        ).length;

        message.textContent =
            "Averages and service counts reflect the selected date range.";

        if (unmatchedCount > 0) {
            message.textContent +=
                ` ${unmatchedCount} service records could not be matched ` +
                "to a building. They are included in the campus summary.";
        }
    } else {
        title.textContent = `Bins at ${selectedBuilding}`;

        setTableHeaders([
            "Bin ID",
            "Average Fullness",
            "Last Completed",
            "Incomplete Services"
        ]);

        const entries = matchingBins.map(bin => ({
            ...bin, records: matchingRecords.filter(record => getRecordBinId(record) === bin.id)
        }));
        const sortedBins = filterAndSortRows(entries, "id");

        for (const bin of sortedBins) {
            const binRecords = matchingRecords.filter(record =>
                getRecordBinId(record) === bin.id
            );

            const row = document.createElement("tr");

            addCell(row, bin.id);
            addCell(row, getAverageFullness(binRecords));
            addCell(row, getLastCompleted(bin.id));

            const incompleteCell = addCell(row, "");
            addIncompleteDetails(incompleteCell, binRecords);

            body.appendChild(row);
        }

        showTableResults(sortedBins.length, entries.length, 4);
        message.textContent =
            "Average fullness and incomplete services reflect the selected " +
            "date range. Last Completed uses all available history.";
    }
}

function updateSummary() {
    if (!dashboardReady) return;
    const selectedBuilding = buildingFilter.value;
    const selectedRange = dateRangeFilter.value;

    //empty building selection = whole campus
    const matchingBins = bins.filter(bin =>
        (selectedBuilding === "" || bin.building === selectedBuilding) &&
        (streamFilter.value === "" || bin.wasteStream === streamFilter.value)
    );

    const matchingBinIds = new Set(matchingBins.map(bin => bin.id));

    //include today and preceding days

    const now = new Date();
    const cutoff = new Date(now);
    cutoff.setHours(0,0,0,0);

    if (selectedRange !== "all") {
        cutoff.setDate(cutoff.getDate() - (Number(selectedRange) - 1));
    }

    const matchingRecords = serviceRecords.filter(record => {
        const binId = String(record.bin_id ?? "").trim().toUpperCase();

        //campus totals include records even if their bin is missing from inventory
        //a building view needs a matching bin
        if ((selectedBuilding !== "" || streamFilter.value !== "") && !matchingBinIds.has(binId)) {
            return false;
        }

        if (selectedRange === "all") {
            return true;
        }

        const date = String(record.date ?? "").trim();
        const time = String(record.time ?? "").trim() || "00:00";
        const recordedAt = new Date(`${date}T${time}`);

        return Number.isFinite(recordedAt.getTime()) &&
            recordedAt >= cutoff && recordedAt <= now;
    });

    const completed = matchingRecords.filter(record =>
        String(record.service_completed).trim().toLowerCase() === "yes"
    ).length;

    const incomplete = matchingRecords.filter(record =>
        String(record.service_completed).trim().toLowerCase() === "no"
    ).length;

    //skip missing or invalid readings instead of making them zero
    const fullnessValues = matchingRecords
        .map(record => String(record.fullness ?? "").trim())
        .filter(value => value !== "")
        .map(Number)
        .filter(value =>
            Number.isFinite(value) && value >= 0 && value <= 100
        );

        const averageFullness = fullnessValues.length > 0 ? Math.round (
            fullnessValues.reduce((sum, value) => sum + value, 0) / fullnessValues.length
        ) + "%"
        : "No data";

    document.getElementById("binCount").textContent = matchingBins.length;
    document.getElementById("averageFullness").textContent = averageFullness;
    document.getElementById("completedCount").textContent = completed;
    const incompleteCount = document.getElementById("incompleteCount");
    incompleteCount.textContent = incomplete;
    incompleteCount.closest(".stat").classList.toggle("has-incomplete", incomplete > 0);
    document.getElementById("overviewTitle").textContent = 
        selectedBuilding ? `${selectedBuilding} Overview` : "Campus Overview";
    dashboardMessage.textContent =
        `Loaded records: ${matchingRecords.length} service records in this selection.`;

    updateOverviewTable(matchingBins, matchingRecords);
    renderRankings(matchingBins, matchingRecords);
}

buildingFilter.addEventListener("change", () => selectBuilding(buildingFilter.value));
streamFilter.addEventListener("change", updateSummary);
tableSearch.addEventListener("input", updateSummary);
tableSort.addEventListener("change", updateSummary);
recordsOnly.addEventListener("change", updateSummary);
backToCampus.addEventListener("click", () => selectBuilding(""));
dateRangeFilter.addEventListener("change", updateSummary);
loadDashboard();
// Show only the highest completed-pickup count, including every tie.
function renderRankings(selectedBins, records) {
    const buildingView = buildingFilter.value !== "";
    const labels = new Map(selectedBins.map(bin => [bin.id, buildingView ? bin.id : bin.building]));
    const counts = new Map();
    let unmatched = 0;
    for (const record of records) {
        if (String(record.service_completed).trim().toLowerCase() !== "yes") continue;
        const label = labels.get(getRecordBinId(record));
        if (!label) { unmatched++; continue; }
        counts.set(label, (counts.get(label) || 0) + 1);
    }
    const highest = Math.max(0, ...counts.values());
    const leaders = [...counts].filter(([, count]) => count === highest)
        .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
    const noun = buildingView ? "Bin" : "Location";
    document.getElementById("rankingTitle").textContent =
        `${noun}${leaders.length > 1 ? "s" : ""} with the most pickups`;
    const host = document.getElementById("pickupRankings");
    host.replaceChildren();
    for (const [label, count] of leaders) {
        const item = document.createElement("li");
        const name = document.createElement(buildingView ? "strong" : "button");
        name.textContent = label;
        name.className = "pickup-leader-name";
        if (!buildingView) {
            name.type = "button";
            name.addEventListener("click", () => selectBuilding(label));
        }
        const value = document.createElement("span");
        value.textContent = `${count} completed pickup${count === 1 ? "" : "s"}`;
        item.append(name, value);
        host.append(item);
    }
    document.getElementById("rankingNote").textContent =
        (leaders.length ? (leaders.length > 1 ? "Tied for the most completed pickups. " : "") +
            "Within the selected date range and waste stream." : "No completed pickups in this selection.") +
        (unmatched ? ` ${unmatched} completed records could not be matched to a ${buildingView ? "bin" : "building"} and are excluded here.` : "");
}
