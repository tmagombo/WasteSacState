(() => {
    "use strict";
    const D = CalendarData;
    const $ = (id) => document.getElementById(id);
    const controls = [
        "calendarBuilding",
        "calendarStream",
        "calendarView",
        "calendarMonth",
        "calendarPrevious",
        "calendarNext",
        "calendarToday",
    ];
    const todayParts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/Los_Angeles",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).formatToParts(new Date());
    const part = (type) => todayParts.find((p) => p.type === type).value;
    const today = `${part("year")}-${part("month")}-${part("day")}`;
    let anchor = today.slice(0, 7),
        selected = today,
        bins = [],
        records = [],
        ready = false;
    $("calendarMonth").value = anchor;

    function node(tag, text, className) {
        const n = document.createElement(tag);
        if (text !== undefined) {
            n.textContent = text;
        }
        if (className) {
            n.className = className;
        }
        return n;
    }

    function period() {
        const [year, month] = anchor.split("-").map(Number),
            count = Number($("calendarView").value);
        return { year, month: Math.floor((month - 1) / count) * count, count };
    }

    function filtered() {
        const building = $("calendarBuilding").value,
            stream = $("calendarStream").value;
        const selectedBins = bins.filter(
            (b) => (!building || b.building === building) && (!stream || b.stream === stream),
        );
        const ids = new Set(selectedBins.map((b) => b.id));
        return {
            bins: selectedBins,
            records: records.filter((r) => (!building && !stream) || ids.has(D.id(r.bin_id))),
        };
    }

    function recordsOn(rows, date) {
        return rows.filter((r) => D.text(r.date) === date);
    }

    function incomplete(rows) {
        return rows.filter((r) => D.text(r.service_completed).toLowerCase() === "no").length;
    }

    function completed(rows) {
        return rows.filter((r) => D.isYes(r.service_completed)).length;
    }
    const monthName = (y, m) =>
        new Date(Date.UTC(y, m, 1)).toLocaleDateString("en-US", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
        });

    function renderDay(data) {
        const host = $("dayPanel");
        host.replaceChildren();
        host.append(
            node(
                "h3",
                new Date(selected + "T12:00:00Z").toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                    timeZone: "UTC",
                }),
            ),
        );
        const summary = D.dayStatus(data.bins, data.records, selected, today);
        const expected = summary.scheduled;
        const actual = summary.actual;
        host.append(
            node(
                "p",
                `${summary.scheduledCompleted} of ${expected.length} scheduled bins collected`,
            ),
        );
        host.append(node("p", summary.labels.join(" · "), `day-summary status-${summary.state}`));

        function addBinItem(list, bin, description) {
            const item = node("li");
            item.append(
                node("strong", bin.id),
                node(
                    "small",
                    `${bin.building || "Unassigned location"} · ${bin.stream || "Unknown stream"}`,
                ),
                node("small", description),
            );
            list.append(item);
        }

        // Today's outstanding bins are still pending (see the legend), so they get their
        // own list instead of being shown as problems under "Needs attention"
        const isToday = selected === today;
        if (
            selected <= today &&
            (summary.incompleteBins.length || (!isToday && summary.outstanding.length))
        ) {
            host.append(node("h4", "Needs attention"));
            const problems = node("ul", undefined, "day-problems");
            for (const item of summary.incompleteBins) {
                const reasons = item.records
                    .filter((record) => D.text(record.service_completed).toLowerCase() === "no")
                    .map((record) =>
                        [
                            D.text(record.not_serviced_reason),
                            D.text(record.not_serviced_explanation),
                        ]
                            .filter(Boolean)
                            .join(" — "),
                    )
                    .filter(Boolean);
                addBinItem(
                    problems,
                    item.bin,
                    `Incomplete: ${[...new Set(reasons)].join("; ") || "Reason not recorded"}`,
                );
            }
            if (!isToday) {
                for (const bin of summary.outstanding) {
                    addBinItem(
                        problems,
                        bin,
                        "Unconfirmed: no completed or incomplete service recorded.",
                    );
                }
            }
            host.append(problems);
        }

        if (isToday && summary.outstanding.length) {
            host.append(node("h4", "Still pending today"));
            const pending = node("ul");
            for (const bin of summary.outstanding) {
                addBinItem(pending, bin, "Pending: no completed or incomplete service recorded yet.");
            }
            host.append(pending);
        }

        host.append(node("h4", "Expected from current schedule"));
        const scheduled = node("ul");
        for (const bin of expected.sort((a, b) =>
            a.id.localeCompare(b.id, undefined, { numeric: true }),
        )) {
            const li = node("li");
            li.append(
                node("strong", bin.id),
                node(
                    "small",
                    `${bin.building || "Unassigned location"} · ${bin.stream || "Unknown stream"}`,
                ),
            );
            const binRows = actual.filter((r) => D.id(r.bin_id) === bin.id);
            li.append(
                node(
                    "small",
                    binRows.length
                        ? `${completed(binRows)} completed · ${incomplete(binRows)} incomplete records`
                        : "No service record for this date",
                ),
            );
            scheduled.append(li);
        }
        if (!expected.length) {
            scheduled.append(node("li", "No expected bins found in the available schedule."));
        }
        host.append(scheduled, node("h4", "Service records on this date"));
        const actualList = node("ul");
        for (const r of actual) {
            const status = D.isYes(r.service_completed)
                ? "Completed"
                : D.text(r.service_completed).toLowerCase() === "no"
                  ? "Incomplete"
                  : "Status not recorded";
            const li = node(
                "li",
                `${D.text(r.time)} · ${D.id(r.bin_id) || "Unknown bin"} · ${status}`,
            );
            if (status === "Incomplete") {
                li.append(
                    node(
                        "small",
                        [D.text(r.not_serviced_reason), D.text(r.not_serviced_explanation)]
                            .filter(Boolean)
                            .join(" — ") || "Reason not recorded",
                    ),
                );
            }
            actualList.append(li);
        }
        if (!actual.length) {
            actualList.append(node("li", "No records found for this date."));
        }
        host.append(actualList);
        const link = node("a", "Open all service records");
        link.href = "records.html";
        host.append(link);
    }

    function render() {
        if (!ready) {
            return;
        }
        const data = filtered(),
            p = period(),
            host = $("calendarGrid");
        host.replaceChildren();
        host.classList.toggle("multi-month", p.count > 1);
        $("calendarTitle").textContent =
            p.count === 1
                ? monthName(p.year, p.month)
                : `${monthName(p.year, p.month)} – ${monthName(p.year, p.month + p.count - 1)}`;
        for (let offset = 0; offset < p.count; offset++) {
            const m = p.month + offset;
            const block = node("section", undefined, "month-block");
            // Month view already shows this month in the main calendar title.
            if (p.count > 1) {
                block.append(node("h3", monthName(p.year, m)));
            }
            const grid = node("div", undefined, "month-days");
            D.days.forEach((day) => grid.append(node("span", day, "weekday")));
            const start = new Date(Date.UTC(p.year, m, 1)).getUTCDay(),
                length = new Date(Date.UTC(p.year, m + 1, 0)).getUTCDate();
            for (let blank = 0; blank < start; blank++) {
                grid.append(node("span"));
            }
            for (let day = 1; day <= length; day++) {
                const date = D.dateKey(p.year, m, day);
                const summary = D.dayStatus(data.bins, data.records, date, today);
                const btn = node("button", undefined, `calendar-day status-${summary.state}`);
                btn.type = "button";
                btn.append(node("b", day));
                btn.setAttribute("aria-pressed", String(selected === date));
                btn.classList.toggle("is-today", date === today);
                btn.setAttribute("aria-controls", "dayPanel");
                const progress = `${summary.scheduledCompleted}/${summary.scheduled.length}`;
                const description = `${summary.scheduledCompleted} of ${summary.scheduled.length} scheduled bins collected. ${summary.labels.join(". ")}`;
                btn.setAttribute("aria-label", `${date}: ${description}`);
                if (p.count > 1) {
                    // Quarter, half-year and year views have no room for the
                    // labels: show the count only. The full text is in the
                    // tooltip and in the day panel when the day is clicked.
                    btn.title = description;
                    if (summary.scheduled.length) {
                        btn.append(node("span", progress, "day-progress"));
                    }
                } else {
                    btn.append(node("span", `${progress} collected`, "day-progress"));
                    for (const label of summary.labels) {
                        btn.append(node("span", label, "day-status"));
                    }
                }
                btn.addEventListener("click", () => {
                    selected = date;
                    host.querySelectorAll("[aria-pressed]").forEach((el) =>
                        el.setAttribute("aria-pressed", "false"),
                    );
                    btn.setAttribute("aria-pressed", "true");
                    renderDay(data);
                });
                grid.append(btn);
            }
            block.append(grid);
            host.append(block);
        }

        // Month view compares the shown month with the 5 months before it (one bar
        // alone isn't a comparison); the longer views compare the months on screen.
        const months = [];
        for (let offset = p.count === 1 ? -5 : 0; offset < p.count; offset++) {
            const d = new Date(Date.UTC(p.year, p.month + offset, 1));
            const prefix = D.dateKey(d.getUTCFullYear(), d.getUTCMonth(), 1).slice(0, 7);
            months.push({
                label: monthName(d.getUTCFullYear(), d.getUTCMonth()),
                count: completed(
                    data.records.filter(
                        (r) => D.validDate(r.date) && D.text(r.date).startsWith(prefix + "-"),
                    ),
                ),
            });
        }
        renderDay(data);
        const comparison = $("monthlyComparison");
        comparison.replaceChildren();
        const max = Math.max(1, ...months.map((m) => m.count));
        for (const m of months) {
            const row = node("div", undefined, "monthly-row"),
                track = node("div", undefined, "monthly-track"),
                bar = node("div", undefined, "monthly-bar");
            bar.style.width = `${(m.count / max) * 100}%`;
            track.append(bar);
            track.setAttribute("aria-hidden", "true");
            row.append(node("span", m.label), track, node("strong", m.count));
            comparison.append(row);
        }
        const unknown = data.bins.filter((b) => b.active && !b.schedule.known).length;
        const invalid = records.filter((r) => !D.validDate(r.date)).length;
        $("calendarStatus").textContent =
            `Loaded ${bins.length} bins and ${records.length} service records. ${unknown} active bins in this selection have unavailable or unsupported schedules.` +
            (invalid
                ? ` ${invalid} records have invalid dates and cannot appear on the calendar.`
                : "");
    }

    function ensureSelected() {
        const p = period(),
            first = D.dateKey(p.year, p.month, 1),
            last = D.dateKey(p.year, p.month + p.count - 1, 31);
        if (selected < first || selected > last) {
            selected = first;
        }
    }

    async function load() {
        ready = false;
        controls.forEach((id) => ($(id).disabled = true));
        $("calendarReload").disabled = true;
        $("calendarStatus").textContent = "Loading Smartsheet records…";
        // Clear stale numbers so a failed refresh cannot look current.
        $("calendarGrid").replaceChildren();
        $("monthlyComparison").replaceChildren();
        $("dayPanel").replaceChildren(node("p", "Loading…"));
        try {
            const fetchRows = async (url) => {
                const r = await fetch(url, { cache: "no-store" });
                if (!r.ok) {
                    throw new Error(`Request failed (${r.status})`);
                }
                const rows = await r.json();
                if (!Array.isArray(rows)) {
                    throw new Error("Expected a list");
                }
                return rows;
            };
            const [binRows, serviceRows] = await Promise.all([
                fetchRows("/api/bins"),
                fetchRows("/api/service-records"),
            ]);
            bins = D.bins(binRows);
            records = serviceRows;
            for (const [id, key, label] of [
                ["calendarBuilding", "building", "WHOLE CAMPUS"],
                ["calendarStream", "stream", "All Streams"],
            ]) {
                const old = $(id).value;
                $(id).replaceChildren(new Option(label, ""));
                [...new Set(bins.map((b) => b[key]).filter(Boolean))]
                    .sort()
                    .forEach((v) => $(id).add(new Option(v, v)));
                if ([...$(id).options].some((o) => o.value === old)) {
                    $(id).value = old;
                }
            }
            ready = true;
            controls.forEach((id) => ($(id).disabled = false));
            render();
        } catch (error) {
            console.error("Calendar load failed:", error);
            $("calendarStatus").textContent =
                "Could not load calendar data. Check that the server and Smartsheet connection are available, then refresh data.";
            $("dayPanel").replaceChildren();
        } finally {
            $("calendarReload").disabled = false;
        }
    }
    ["calendarBuilding", "calendarStream"].forEach((id) =>
        $(id).addEventListener("change", render),
    );
    $("calendarView").addEventListener("change", () => {
        ensureSelected();
        render();
    });
    $("calendarMonth").addEventListener("change", () => {
        const v = $("calendarMonth").value;
        if (!/^\d{4}-\d{2}$/.test(v) || Number(v.slice(0, 4)) < 1000) {
            return;
        }
        anchor = v;
        ensureSelected();
        render();
    });

    function move(direction) {
        const p = period(),
            d = new Date(Date.UTC(p.year, p.month + direction * p.count, 1));
        anchor = D.dateKey(d.getUTCFullYear(), d.getUTCMonth(), 1).slice(0, 7);
        $("calendarMonth").value = anchor;
        ensureSelected();
        render();
    }
    $("calendarPrevious").addEventListener("click", () => move(-1));
    $("calendarNext").addEventListener("click", () => move(1));
    $("calendarToday").addEventListener("click", () => {
        anchor = today.slice(0, 7);
        selected = today;
        $("calendarMonth").value = anchor;
        render();
    });
    $("calendarReload").addEventListener("click", load);
    load();
})();
