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
        // Accept explicit day lists only. Ambiguous ranges/seasonal/alternate-week rules are not guessed.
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
        if (tokens.some((token) => !Object.hasOwn(names, token))) {
            return { days: [], known: false };
        }
        return { days: [...new Set(tokens.map((token) => names[token]))], known: true };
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
    const api = { text, id, isYes, days, parseSchedule, bins, dateKey, validDate, expected };
    if (typeof module !== "undefined" && module.exports) {
        module.exports = api;
    } else {
        root.CalendarData = api;
    }
})(globalThis);
