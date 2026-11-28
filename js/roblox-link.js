import { apiRequest } from "./utils/api.js";

export function initializeRobloxLink(csrfToken) {
    document.querySelectorAll("[data-roblox-link]").forEach(panel => {
        const status = panel.querySelector("[data-link-status]");
        const codePanel = panel.querySelector("[data-link-code-panel]");
        const codeElement = panel.querySelector("[data-link-code]");
        const expiryElement = panel.querySelector("[data-link-expiry]");
        const startButton = panel.querySelector("[data-link-start]");
        const checkButton = panel.querySelector("[data-link-check]");
        const copyButton = panel.querySelector("[data-link-copy]");
        let expiresAt = null;
        let pollTimer = null;
        let pollDelay = 3000;

        function showStatus(message, isError = false) {
            status.textContent = message;
            status.classList.toggle("is-error", isError);
        }

        function stopPolling() {
            window.clearTimeout(pollTimer);
            pollTimer = null;
        }

        async function refreshStatus() {
            const link = await apiRequest("/api/roblox/link/status");
            if (link.linked && link.account && link.account.username) {
                stopPolling();
                expiresAt = null;
                showStatus(`Compte Roblox lié : @${link.account.username}`);
                codePanel.hidden = true;
                startButton.hidden = true;
                checkButton.hidden = true;
                return true;
            }
            showStatus("Aucun compte Roblox n’est lié.");
            return false;
        }

        function scheduleStatusCheck() {
            if (!expiresAt) {
                return;
            }
            const remaining = expiresAt.getTime() - Date.now();
            if (remaining <= 0) {
                stopPolling();
                expiresAt = null;
                codePanel.hidden = true;
                checkButton.hidden = true;
                showStatus("Le code a expiré. Génère-en un nouveau pour lier ton compte.");
                return;
            }
            pollTimer = window.setTimeout(checkLinkStatus, Math.min(pollDelay, remaining));
            pollDelay = Math.min(Math.round(pollDelay * 1.5), 15000);
        }

        async function checkLinkStatus() {
            try {
                const linked = await refreshStatus();
                if (!linked) {
                    showStatus("En attente de la confirmation dans le jeu Roblox Omega…");
                    scheduleStatusCheck();
                }
            } catch (error) {
                showStatus(error.message || "Impossible d’actualiser la liaison.", true);
                scheduleStatusCheck();
            }
        }

        startButton.addEventListener("click", async () => {
            stopPolling();
            startButton.disabled = true;
            showStatus("Préparation de la liaison Roblox…");
            try {
                const challenge = await apiRequest("/api/roblox/link/start", {
                    method: "POST",
                    csrfToken,
                    body: {}
                });
                if (!challenge || typeof challenge !== "object") {
                    throw new Error("Le serveur a renvoyé un code de liaison invalide.");
                }
                const challengeExpiry = new Date(challenge.expiresAt);
                if (
                    typeof challenge.code !== "string" ||
                    Number.isNaN(challengeExpiry.getTime()) ||
                    challengeExpiry.getTime() <= Date.now()
                ) {
                    throw new Error("Le serveur a renvoyé un code de liaison invalide.");
                }

                codeElement.textContent = challenge.code;
                expiryElement.textContent = `Le code expire à ${challengeExpiry.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`;
                expiresAt = challengeExpiry;
                pollDelay = 3000;
                codePanel.hidden = false;
                checkButton.hidden = false;
                startButton.textContent = "Générer un nouveau code";
                showStatus("Saisis ce code dans le jeu Roblox Omega. La page actualisera le statut automatiquement.");
                scheduleStatusCheck();
            } catch (error) {
                showStatus(error.message || "Impossible de démarrer la liaison Roblox.", true);
                scheduleStatusCheck();
            } finally {
                startButton.disabled = false;
            }
        });

        copyButton.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(codeElement.textContent);
                showStatus("Code copié. Saisis-le dans le jeu Roblox Omega.");
            } catch {
                showStatus("Copie indisponible : sélectionne le code pour le copier.", true);
            }
        });

        checkButton.addEventListener("click", async () => {
            checkButton.disabled = true;
            stopPolling();
            await checkLinkStatus();
            checkButton.disabled = false;
        });

        refreshStatus().catch(error => {
            showStatus(error.message || "Impossible de charger l’état de la liaison Roblox.", true);
        });
    });
}
