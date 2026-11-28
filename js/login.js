import { apiRequest, apiUrl } from "./utils/api.js";

const form = document.getElementById("roblox-login-form");
const rememberMe = document.getElementById("remember-me");
const result = document.getElementById("login-result");
const authErrors = {
    cancelled: "La connexion a été annulée.",
    failed: "Roblox n’a pas pu valider la connexion. Réessaie.",
    invalid_state: "La session de connexion a expiré. Relance la connexion."
};

const errorCode = new URLSearchParams(window.location.search).get("auth");
if (errorCode && authErrors[errorCode]) {
    result.textContent = authErrors[errorCode];
}

form.addEventListener("submit", async event => {
    event.preventDefault();
    result.textContent = "Redirection sécurisée vers Roblox…";
    const remember = rememberMe.checked ? "true" : "false";
    window.location.assign(apiUrl(`/auth/roblox?remember=${remember}`));
});

try {
    const session = await apiRequest("/api/session");
    if (session.authenticated) {
        window.location.replace("/access.html");
    }
} catch (error) {
    result.textContent = error.message;
}
