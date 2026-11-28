import { apiRequest } from "./utils/api.js";

const name = document.getElementById("access-name");
const staffButton = document.getElementById("staff-access");
const playerButton = document.getElementById("player-access");
const staffNote = document.getElementById("staff-access-note");
const status = document.getElementById("access-result");
const logoutButton = document.getElementById("access-logout");
let csrfToken = "";

function showError(error) {
    status.textContent = error.message || "Une erreur est survenue. Réessaie.";
    status.classList.add("is-error");
}

async function selectRole(role) {
    status.textContent = "Ouverture de ton espace…";
    try {
        await apiRequest("/api/access/role", {
            method: "POST",
            csrfToken,
            body: { role }
        });
        window.location.replace(role === "staff" ? "/espace-admin/espace-admin.html" : "/espace-utilisateur.html");
    } catch (error) {
        showError(error);
    }
}

playerButton.addEventListener("click", () => selectRole("player"));
staffButton.addEventListener("click", () => selectRole("staff"));
logoutButton.addEventListener("click", async () => {
    try {
        await apiRequest("/api/logout", { method: "POST", csrfToken });
        window.location.replace("/login.html");
    } catch (error) {
        showError(error);
    }
});

try {
    const session = await apiRequest("/api/session");
    if (!session.authenticated) {
        window.location.replace("/login.html");
    } else {
        csrfToken = session.csrfToken;
        name.textContent = session.user.displayName || `@${session.user.username}`;
        playerButton.disabled = false;
        staffButton.disabled = !session.canAccessStaff;
        logoutButton.disabled = false;
        staffNote.textContent = session.canAccessStaff
            ? `Connecté en tant que @${session.user.username}`
            : "Cet espace est réservé aux comptes de la liste staff.";
    }
} catch (error) {
    showError(error);
}
