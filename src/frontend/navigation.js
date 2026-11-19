(() => {
    const sidebar = document.createElement("aside");
    sidebar.className = "site-sidebar";
    sidebar.id = "siteSidebar";
    const brand = document.createElement("a");
    brand.href = "dashboard.html";
    brand.className = "site-brand";

    // CSS controls the displayed size; keep the original image proportions.
    const logo = document.createElement("img");
    logo.src = "assets/vexus-logo.png";
    logo.alt = "Vexus — Dashboard";
    logo.className = "site-logo";
    logo.width = 830;
    logo.height = 350;
    brand.append(logo);

    const nav = document.createElement("nav");
    nav.setAttribute("aria-label", "Main navigation");
    const page = location.pathname.split("/").pop() || "index.html";
    let current = null;

    // [page, menu label, header image name in assets/headers/]
    for (const [group, items] of [
        [
            "OVERVIEW",
            [
                ["dashboard.html", "Dashboard", "dashboard"],
                ["graphs.html", "Graphs", "graphs"],
                ["calendar.html", "Calendar", "calendar"],
            ],
        ],
        [
            "SERVICE",
            [
                ["index.html", "Driver Form", "driver-form"],
                ["records.html", "Records", "records"],
                ["qr-codes.html", "QR Codes", "qr-codes"],
            ],
        ],
        ["PROJECT", [["about.html", "About", "about"]]],
    ]) {
        const heading = document.createElement("p");
        heading.className = "nav-group";
        heading.textContent = group;
        nav.append(heading);
        for (const [href, label, art] of items) {
            const link = document.createElement("a");
            link.href = href;
            link.textContent = label;
            if (page === href) {
                link.setAttribute("aria-current", "page");
                current = { label, art };
            }
            nav.append(link);
        }
    }

    // Replace the header text with this page's title image: gold on the
    // green bar, and the green version for printing on white paper.
    // The alt text keeps the page name readable for screen readers.
    const headerTitle = document.querySelector(".topbar h1");
    if (current && headerTitle) {
        const titleImage = (color, alt, className) => {
            const img = document.createElement("img");
            img.src = `assets/headers/${current.art}-${color}.png`;
            img.alt = alt;
            img.className = className;
            return img;
        };
        headerTitle.className = "page-title";
        headerTitle.replaceChildren(
            titleImage("gold", `${current.label} — WasteSacState`, "page-title-screen"),
            titleImage("green", "", "page-title-print"),
        );
        headerTitle.parentElement.querySelector("p")?.remove();
    }

    sidebar.append(brand, nav);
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
