import { apiRequest } from "./utils/api.js";
import { initializeRobloxLink } from "./roblox-link.js";
import { initializePlayerSanctions } from "./moderation.js";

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
        const { username, displayName, discordId } = session.user;
        const accountName = username || "membre";
        document.getElementById("user-name").textContent = displayName || `@${accountName}`;
        document.getElementById("user-handle").textContent = `@${accountName}`;
        document.getElementById("user-avatar").textContent = accountName.slice(0, 1).toUpperCase();
        document.getElementById("user-id").textContent = `Identifiant Discord : ${discordId}`;
        status.textContent = "Session Discord vérifiée.";
        csrfToken = session.csrfToken;
        logoutButton.disabled = false;
        initializeRobloxLink(csrfToken);
        initializePlayerSanctions(csrfToken);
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
