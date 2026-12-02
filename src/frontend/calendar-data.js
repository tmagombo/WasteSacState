/* Pure helpers shared by the calendar and its fixture tests. */
(function (root) {
    const text = (value) => String(value ?? "").trim();
    const id = (value) => text(value).toUpperCase();
    const isYes = (value) => value === true || text(value).toLowerCase() === "yes";
    const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

    function parseSchedule(value) {
        const source = text(value).toUpperCase();
        if (!source) {
            return { days: [], known: false };
        }
        // Accept day lists ("MON/WED/FRI") and simple ranges ("MON-FRI", "MON-SAT").
        // Seasonal or alternate-week rules are not guessed.
        const tokens = source.split(/[\s,;/&]+/).filter(Boolean);
        const names = {
            SUNDAY: 0,
            SUN: 0,
            MONDAY: 1,
            MON: 1,
            TUESDAY: 2,
            TUES: 2,
            TUE: 2,
            WEDNESDAY: 3,
            WED: 3,
            THURSDAY: 4,
            THURS: 4,
            THU: 4,
            FRIDAY: 5,
            FRI: 5,
            SATURDAY: 6,
            SAT: 6,
        };
        const found = [];
        for (const token of tokens) {
            if (Object.hasOwn(names, token)) {
                found.push(names[token]);
                continue;
            }
            // "MON-FRI" = every day from Monday through Friday
            const [first, last, extra] = token.split("-");
            if (
                extra !== undefined ||
                !Object.hasOwn(names, first) ||
                !Object.hasOwn(names, last) ||
                names[first] > names[last]
            ) {
                return { days: [], known: false };
            }
            for (let day = names[first]; day <= names[last]; day++) {
                found.push(day);
            }
        }
        return { days: [...new Set(found)], known: true };
    }

    function bins(rows) {
        return rows
            .map((row) => ({
                id: id(row["Bin ID"]),
                building: text(row["Building / Service Location"]),
                stream: text(row["Waste Stream"]),
                active: isYes(row.Active),
                schedule: parseSchedule(row["Current Service Days"]),
            }))
            .filter((bin) => bin.id);
    }

    function dateKey(year, month, day) {
        return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }

    function validDate(value) {
        const s = text(value);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
            return false;
        }
        const d = new Date(s + "T12:00:00Z");
        return Number.isFinite(+d) && d.toISOString().slice(0, 10) === s;
    }

    function expected(bins, date) {
        const weekday = new Date(date + "T12:00:00Z").getUTCDay();
        return bins.filter(
            (bin) => bin.active && bin.schedule.known && bin.schedule.days.includes(weekday),
        );
    }
    // Count bins, not submissions: repeated visits must not inflate daily totals.
    function dayStatus(bins, records, date, today) {
        const scheduled = expected(bins, date);
        const actual = records.filter((record) => text(record.date) === date);
        const inventory = new Map(bins.map((bin) => [bin.id, bin]));
        const groups = new Map();

        for (const record of actual) {
            const key = id(record.bin_id) || "Unknown bin";
            if (!groups.has(key)) {
                groups.set(key, []);
            }
            groups.get(key).push(record);
        }

        const completedIds = new Set();
        const incompleteBins = [];
        for (const [key, rows] of groups) {
            if (rows.some((record) => isYes(record.service_completed))) {
                completedIds.add(key);
            } else if (
                rows.some((record) => text(record.service_completed).toLowerCase() === "no")
            ) {
                incompleteBins.push({
                    bin: inventory.get(key) || {
                        id: key,
                        building: "Unknown location",
                        stream: "",
                    },
                    records: rows,
                });
            }
        }

        const incompleteIds = new Set(incompleteBins.map((item) => item.bin.id));
        const outstanding = scheduled.filter(
            (bin) => !completedIds.has(bin.id) && !incompleteIds.has(bin.id),
        );
        const scheduledCompleted = scheduled.filter((bin) => completedIds.has(bin.id)).length;
        const unknownSchedules = bins.filter((bin) => bin.active && !bin.schedule.known).length;
        let state = "neutral";
        const labels = [];

        if (date > today) {
            labels.push(
                scheduled.length ? `${scheduled.length} scheduled` : "No scheduled pickups",
            );
        } else {
            if (incompleteBins.length) {
                labels.push(`${incompleteBins.length} incomplete`);
            }
            if (outstanding.length) {
                labels.push(`${outstanding.length} ${date < today ? "unconfirmed" : "pending"}`);
            }
            if (incompleteBins.length || (date < today && outstanding.length)) {
                state = "problem";
            } else if (scheduled.length && scheduledCompleted === scheduled.length) {
                // Bins with no schedule were never due, so they don't block this
                // (the status line above the calendar counts them separately)
                state = "complete";
                labels.push("All scheduled collected");
            }
            if (!labels.length) {
                labels.push(unknownSchedules ? "Schedule unavailable" : "No scheduled pickups");
            }
        }

        return {
            scheduled,
            actual,
            completedIds,
            scheduledCompleted,
            incompleteBins,
            outstanding,
            state,
            labels,
        };
    }

    const api = {
        text,
        id,
        isYes,
        days,
        parseSchedule,
        bins,
        dateKey,
        validDate,
        expected,
        dayStatus,
    };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    } else {
        root.CalendarData = api;
    }
})(globalThis);
