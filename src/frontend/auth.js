// Login check for every page (login.html only uses the helpers at the top).
// Each page loads Supabase's script and then this file at the top of its <head>,
// so it runs before the page's own scripts.
(() => {
    // Which roles can open each page. Pages not listed are admin-only.
    const PAGE_ROLES = {
        "index.html": ["driver", "admin"],
        "about.html": ["driver", "admin"],
        "account.html": ["driver", "admin"],
    };
    // Where each role lands after logging in
    const HOME = { admin: "dashboard.html", driver: "index.html" };

    // "/records.html?x=1" -> "records.html", "/" -> "index.html"
    const pageName = (path) => path.split("?")[0].split("/").pop() || "index.html";
    const canOpen = (role, path) => (PAGE_ROLES[pageName(path)] || ["admin"]).includes(role);

    // The browser's own fetch, before we wrap it below
    const realFetch = window.fetch.bind(window);

    // One Supabase client per page, created from the server's /api/auth-config
    let clientPromise = null;
    function getClient() {
        clientPromise ||= realFetch("/api/auth-config")
            .then((response) => {
                if (!response.ok) throw new Error(`auth-config failed (${response.status})`);
                return response.json();
            })
            .then((config) => supabase.createClient(config.url, config.publishableKey));
        return clientPromise;
    }

    window.Auth = { HOME, canOpen, getClient };

    const page = pageName(location.pathname);
    if (page === "login.html") {
        return;
    }

    // Keep the page hidden until we know who is looking, so an admin page
    // never flashes on screen for someone who can't see it. (!important so
    // navigation.css's 3-second "show anyway" fallback can't override it.)
    const hide = document.createElement("style");
    hide.textContent = "html.auth-checking body { visibility: hidden !important; }";
    document.head.append(hide);
    document.documentElement.classList.add("auth-checking");

    // Send the person to the login page, and back here afterwards
    function goToLogin() {
        location.replace(`login.html?next=${encodeURIComponent(page + location.search)}`);
    }
    // A promise that never settles: used while the browser is leaving the page
    const leaving = () => new Promise(() => {});

    // Resolves with { client, user, role } once the person may see this page
    const ready = (async () => {
        const client = await getClient();
        const { data } = await client.auth.getSession();
        const session = data.session;
        if (!session) {
            goToLogin();
            return leaving();
        }
        const role = session.user.app_metadata?.role;
        if (!canOpen(role, page)) {
            // A driver opening an admin page goes to their own home page instead
            location.replace(HOME[role] || "login.html");
            return leaving();
        }
        return { client, user: session.user, role };
    })();
    window.Auth.ready = ready;

    // Add the login token to every request to our own /api/, so no page
    // has to remember to. Other requests (like Supabase's) pass straight through.
    window.fetch = async (input, init = {}) => {
        const url = new URL(input instanceof Request ? input.url : String(input), location.href);
        if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) {
            return realFetch(input, init);
        }
        const { client } = await ready;
        // getSession refreshes the token first if it has expired
        const { data } = await client.auth.getSession();
        const headers = new Headers(init.headers || (input instanceof Request ? input.headers : undefined));
        headers.set("Authorization", `Bearer ${data.session?.access_token ?? ""}`);
        const response = await realFetch(input, { ...init, headers });
        if (response.status === 401) {
            // Login no longer valid: forget it on this device, then log in again
            await client.auth.signOut({ scope: "local" });
            goToLogin();
        }
        return response;
    };

    // Resolves once the page and navigation.js's side panel are built.
    // (This file runs in <head> while the page is still loading, and
    // DOMContentLoaded fires only after deferred scripts like navigation.js.)
    const pageBuilt = new Promise((resolve) =>
        document.addEventListener("DOMContentLoaded", resolve),
    );
    const whenPageReady = (callback) => pageBuilt.then(callback);

    ready
        .then(({ client, role }) => {
            whenPageReady(() => {
                const nav = document.querySelector(".site-sidebar nav");
                if (nav) {
                    // Side panel: only the pages this role can open...
                    nav.querySelectorAll("a").forEach((link) => {
                        if (!canOpen(role, link.getAttribute("href"))) link.remove();
                    });
                    // ...and no group headings left with nothing under them
                    nav.querySelectorAll(".nav-group").forEach((heading) => {
                        if (heading.nextElementSibling?.tagName !== "A") heading.remove();
                    });
                }

                // Top right of the green header: Change password and Log out
                // (always visible, even on phones where the side panel is hidden)
                const header = document.querySelector(".topbar");
                if (header) {
                    const account = document.createElement("div");
                    account.className = "topbar-account";
                    if (page !== "account.html") {
                        const changePassword = document.createElement("a");
                        changePassword.href = "account.html";
                        changePassword.textContent = "Change password";
                        account.append(changePassword);
                    }
                    const logout = document.createElement("button");
                    logout.type = "button";
                    logout.textContent = "Log out";
                    logout.addEventListener("click", async () => {
                        logout.disabled = true;
                        await client.auth.signOut();
                        location.replace("login.html");
                    });
                    account.append(logout);
                    header.append(account);
                }
                document.documentElement.classList.remove("auth-checking");
            });
        })
        .catch((error) => {
            // Couldn't reach the server or Supabase: show the page with a note
            // (the data requests will fail on their own)
            console.error("Login check failed:", error);
            whenPageReady(() => {
                const note = document.createElement("p");
                note.className = "message";
                note.setAttribute("role", "alert");
                note.textContent = "Couldn't check your login. Make sure the server is running, then refresh.";
                document.querySelector("main")?.prepend(note);
                document.documentElement.classList.remove("auth-checking");
            });
        });
})();
