// Change password page (drivers and admins). Checks the current password
// first, so someone picking up a phone that's still logged in can't change it.
(() => {
    const form = document.getElementById("passwordForm");
    const accountEmail = document.getElementById("accountEmail");
    const current = document.getElementById("currentPassword");
    const newPassword = document.getElementById("newPassword");
    const confirmPassword = document.getElementById("confirmPassword");
    const button = document.getElementById("passwordButton");
    const message = document.getElementById("passwordMessage");

    const MIN_LENGTH = 8;

    // Clear the "too short" / "don't match" errors as soon as they retype
    newPassword.addEventListener("input", () => {
        newPassword.setCustomValidity("");
        confirmPassword.setCustomValidity("");
    });
    confirmPassword.addEventListener("input", () => confirmPassword.setCustomValidity(""));

    // Supabase's own messages are fine for things like "same as old password",
    // but a dropped connection or server problem gets a plain explanation
    const describe = (error) =>
        !error.status || error.status >= 500
            ? "Couldn't reach the login service. Check your connection and try again."
            : error.message;

    Auth.ready.then(({ client, user }) => {
        accountEmail.defaultValue = user.email; // defaultValue survives form.reset()

        form.addEventListener("submit", async (event) => {
            event.preventDefault();
            message.textContent = "";
            message.classList.remove("success");

            newPassword.setCustomValidity(
                newPassword.value.length < MIN_LENGTH ? `Use at least ${MIN_LENGTH} characters.` : "",
            );
            confirmPassword.setCustomValidity(
                newPassword.value === confirmPassword.value ? "" : "The new passwords don't match.",
            );
            if (!form.reportValidity()) return;

            if (newPassword.value === current.value) {
                message.textContent = "Choose a new password that's different from your current one.";
                return;
            }

            button.disabled = true;
            button.textContent = "Changing…";
            try {
                // 1. Is the current password right? (Logging in again with it is
                //    how Supabase checks; it keeps the same account signed in.)
                const { error: checkError } = await client.auth.signInWithPassword({
                    email: user.email,
                    password: current.value,
                });
                if (checkError) {
                    message.textContent = checkError.message === "Invalid login credentials"
                        ? "Your current password is wrong."
                        : describe(checkError);
                    return;
                }

                // 2. Save the new password
                const { error } = await client.auth.updateUser({ password: newPassword.value });
                if (error) {
                    message.textContent = describe(error);
                    return;
                }

                form.reset();
                message.textContent = "Password changed. Use your new password next time you log in.";
                message.classList.add("success");
            } catch (error) {
                console.error("Password change failed:", error);
                message.textContent = "Couldn't change your password. Check your connection and try again.";
            } finally {
                button.disabled = false;
                button.textContent = "Change Password";
            }
        });
    }).catch(() => {
        // Login couldn't be checked (auth.js shows a note): the form can't work
        button.disabled = true;
    });
})();
