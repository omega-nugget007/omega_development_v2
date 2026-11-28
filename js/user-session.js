import { apiRequest } from "./utils/api.js";

const status = document.getElementById("user-session-status");
const logoutButton = document.getElementById("user-logout");
let csrfToken = "";

try {
    const session = await apiRequest("/api/session");
    if (!session.authenticated) {
        window.location.replace("/login.html");
    } else if (session.role !== "player") {
        window.location.replace("/access.html");
    } else {
        const { username, displayName, robloxId } = session.user;
        document.getElementById("user-name").textContent = displayName || `@${username}`;
        document.getElementById("user-handle").textContent = `@${username}`;
        document.getElementById("user-avatar").textContent = username.slice(0, 1).toUpperCase();
        document.getElementById("user-id").textContent = `Identifiant Roblox : ${robloxId}`;
        status.textContent = "Session Roblox vérifiée.";
        csrfToken = session.csrfToken;
        logoutButton.disabled = false;
    }
} catch (error) {
    status.textContent = error.message;
    status.classList.add("is-error");
}

logoutButton.addEventListener("click", async () => {
    logoutButton.disabled = true;
    try {
        await apiRequest("/api/logout", { method: "POST", csrfToken });
        window.location.replace("/login.html");
    } catch (error) {
        status.textContent = error.message;
        status.classList.add("is-error");
        logoutButton.disabled = false;
    }
});
