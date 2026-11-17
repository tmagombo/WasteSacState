(() => {
    const sidebar = document.createElement("aside");
    sidebar.className = "site-sidebar";
    sidebar.id = "siteSidebar";
    const brand = document.createElement("a");
    brand.href = "dashboard.html";
    brand.className = "site-brand";
    brand.textContent = "Vexus";
    const subtitle = document.createElement("p");
    subtitle.textContent = "Campus waste collection";
    const nav = document.createElement("nav");
    nav.setAttribute("aria-label", "Main navigation");
    const page = location.pathname.split("/").pop() || "index.html";
    for (const [group, items] of [
        [
            "OVERVIEW",
            [
                ["dashboard.html", "Dashboard"],
                ["graphs.html", "Graphs"],
            ],
        ],
        [
            "SERVICE",
            [
                ["index.html", "Driver Form"],
                ["calendar.html", "Calendar"],
                ["records.html", "Records"],
                ["qr-codes.html", "QR Codes"],
            ],
        ],
        ["PROJECT", [["about.html", "About"]]],
    ]) {
        const heading = document.createElement("p");
        heading.className = "nav-group";
        heading.textContent = group;
        nav.append(heading);
        for (const [href, label] of items) {
            const link = document.createElement("a");
            link.href = href;
            link.textContent = label;
            if (page === href) {
                link.setAttribute("aria-current", "page");
            }
            nav.append(link);
        }
    }
    sidebar.append(brand, subtitle, nav);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "nav-toggle";
    toggle.textContent = "☰ Menu";
    toggle.setAttribute("aria-controls", sidebar.id);
    toggle.setAttribute("aria-expanded", "false");
    const close = () => {
        document.body.classList.remove("nav-open");
        toggle.setAttribute("aria-expanded", "false");
    };
    toggle.addEventListener("click", () => {
        const open = document.body.classList.toggle("nav-open");
        toggle.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && document.body.classList.contains("nav-open")) {
            close();
            toggle.focus();
        }
    });
    document.addEventListener("click", (event) => {
        if (!sidebar.contains(event.target) && !toggle.contains(event.target)) {
            close();
        }
    });
    document.body.prepend(toggle, sidebar);
    document.body.classList.add("has-sidebar");
})();
