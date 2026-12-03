// Login page: signs in with Supabase, then sends each role to its home page
// (or back to the page they were trying to open, like a scanned bin).
(async () => {
    const form = document.getElementById("loginForm");
    const email = document.getElementById("loginEmail");
    const password = document.getElementById("loginPassword");
    const button = document.getElementById("loginButton");
    const message = document.getElementById("loginMessage");

    // Only go back to one of our own pages, never to another website
    const next = new URLSearchParams(location.search).get("next");
    const safeNext = next && /^[a-z0-9-]+\.html(\?[^#]*)?$/i.test(next) ? next : null;
    const goHome = (role) =>
        location.replace(safeNext && Auth.canOpen(role, safeNext) ? safeNext : Auth.HOME[role]);
    const noRole = "This account doesn't have a role yet. Ask an admin to set one.";

    let client;
    try {
        client = await Auth.getClient();
    } catch (error) {
        console.error("Login setup failed:", error);
        message.textContent = "Can't reach the login service. Make sure the server is running.";
        return;
    }

    // Already logged in on this device? Skip the form.
    const { data } = await client.auth.getSession();
    if (data.session) {
        const role = data.session.user.app_metadata?.role;
        if (Auth.HOME[role]) {
            goHome(role);
            return;
        }
        await client.auth.signOut({ scope: "local" });
        message.textContent = noRole;
    }
    button.disabled = false;

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        message.textContent = "";
        if (!email.value.trim() || !password.value) {
            message.textContent = "Enter your email and password.";
            return;
        }

        button.disabled = true;
        button.textContent = "Signing in…";
        const { data, error } = await client.auth.signInWithPassword({
            email: email.value.trim(),
            password: password.value,
        });

        if (error) {
            message.textContent =
                error.message === "Invalid login credentials" ? "Wrong email or password." : error.message;
        } else {
            const role = data.user.app_metadata?.role;
            if (Auth.HOME[role]) {
                goHome(role);
                return;
            }
            await client.auth.signOut({ scope: "local" });
            message.textContent = noRole;
        }
        button.disabled = false;
        button.textContent = "Sign in";
    });
})();
