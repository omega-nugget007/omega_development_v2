import { apiRequest, apiUrl } from "./utils/api.js";

const form = document.getElementById("discord-login-form");
const rememberMe = document.getElementById("remember-me");
const result = document.getElementById("login-result");
const submitButton = form.querySelector('button[type="submit"]');
const authErrors = {
    cancelled: "La connexion Discord a été annulée.",
    failed: "Discord n’a pas pu valider la connexion. Réessaie.",
    invalid_state: "La session de connexion a expiré. Relance la connexion."
};

const errorCode = new URLSearchParams(window.location.search).get("auth");
if (errorCode && authErrors[errorCode]) {
    result.textContent = authErrors[errorCode];
}

form.addEventListener("submit", event => {
    event.preventDefault();
    submitButton.disabled = true;
    result.textContent = "Redirection sécurisée vers Discord…";
    const remember = rememberMe.checked ? "true" : "false";
    window.location.assign(apiUrl(`/auth/discord?remember=${remember}`));
});

try {
    const session = await apiRequest("/api/session");
    if (session.authenticated) {
        window.location.replace("/access.html");
    }
} catch (error) {
    result.textContent = error.message;
    result.classList.add("is-error");
}
