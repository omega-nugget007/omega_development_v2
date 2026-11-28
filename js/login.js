import { apiRequest } from "./utils/api.js";

const form = document.getElementById("roblox-login-form");
const rememberMe = document.getElementById("remember-me");
const usernameInput = document.getElementById("roblox-username");
const result = document.getElementById("login-result");
const verificationStep = document.getElementById("verification-step");
const verificationCode = document.getElementById("verification-code");
const verificationExpiry = document.getElementById("verification-expiry");
const startButton = form.querySelector('button[type="submit"]');
const verifyButton = document.getElementById("verify-roblox-account");
const copyButton = document.getElementById("copy-verification-code");
const restartButton = document.getElementById("restart-roblox-login");
const authErrors = {
    cancelled: "La connexion a été annulée.",
    failed: "La vérification Roblox a échoué. Réessaie.",
    invalid_state: "La session de connexion a expiré. Relance la connexion.",
    verification_expired: "Ce code a expiré. Génère-en un nouveau."
};

const errorCode = new URLSearchParams(window.location.search).get("auth");
if (errorCode && authErrors[errorCode]) {
    result.textContent = authErrors[errorCode];
}

let activeChallenge = null;

function showResult(message, isError = false) {
    result.textContent = message;
    result.classList.toggle("is-error", isError);
}

form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) {
        return;
    }

    startButton.disabled = true;
    showResult("Préparation du code de vérification…");
    try {
        const challenge = await apiRequest("/auth/roblox/verification/start", {
            method: "POST",
            body: {
                username: usernameInput.value.trim(),
                remember: rememberMe.checked
            }
        });
        if (!challenge || typeof challenge !== "object") {
            throw new Error("Le serveur a renvoyé un code de vérification invalide.");
        }
        const expiresAt = new Date(challenge.expiresAt);
        if (
            typeof challenge.challengeId !== "string" ||
            typeof challenge.code !== "string" ||
            Number.isNaN(expiresAt.getTime())
        ) {
            throw new Error("Le serveur a renvoyé un code de vérification invalide.");
        }

        activeChallenge = challenge.challengeId;
        verificationCode.textContent = challenge.code;
        verificationExpiry.textContent = `Ce code expire à ${expiresAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`;
        form.hidden = true;
        verificationStep.hidden = false;
        showResult("");
        verifyButton.focus();
    } catch (error) {
        showResult(error.message || "Impossible de générer le code. Réessaie.", true);
    } finally {
        startButton.disabled = false;
    }
});

copyButton.addEventListener("click", async () => {
    try {
        await navigator.clipboard.writeText(verificationCode.textContent);
        showResult("Code copié.");
    } catch {
        showResult("Copie indisponible : sélectionne le code pour le copier.", true);
    }
});

verifyButton.addEventListener("click", async () => {
    if (!activeChallenge) {
        showResult("Génère un nouveau code de vérification.", true);
        return;
    }

    verifyButton.disabled = true;
    showResult("Vérification du profil Roblox…");
    try {
        await apiRequest("/auth/roblox/verification/complete", {
            method: "POST",
            body: { challengeId: activeChallenge }
        });
        const session = await apiRequest("/api/session");
        if (!session.authenticated) {
            throw new Error("Le serveur n’a pas créé ta session. Réessaie.");
        }
        window.location.replace("/access.html");
    } catch (error) {
        showResult(error.message || "La vérification n’a pas abouti. Réessaie.", true);
        verifyButton.disabled = false;
    }
});

restartButton.addEventListener("click", () => {
    activeChallenge = null;
    verificationCode.textContent = "";
    verificationStep.hidden = true;
    form.hidden = false;
    showResult("");
    usernameInput.focus();
});

try {
    const session = await apiRequest("/api/session");
    if (session.authenticated) {
        window.location.replace("/access.html");
    }
} catch (error) {
    showResult(error.message, true);
}
