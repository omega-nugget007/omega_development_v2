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

        function showStatus(message, isError = false) {
            status.textContent = message;
            status.classList.toggle("is-error", isError);
        }

        async function refreshStatus() {
            const link = await apiRequest("/api/roblox/link/status");
            if (link.linked && link.account && link.account.username) {
                showStatus(`Compte Roblox lié : @${link.account.username}`);
                codePanel.hidden = true;
                startButton.hidden = true;
                checkButton.hidden = true;
                return true;
            }
            showStatus("Aucun compte Roblox n’est lié.");
            return false;
        }

        startButton.addEventListener("click", async () => {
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
                const expiresAt = new Date(challenge.expiresAt);
                if (
                    typeof challenge.code !== "string" ||
                    Number.isNaN(expiresAt.getTime())
                ) {
                    throw new Error("Le serveur a renvoyé un code de liaison invalide.");
                }

                codeElement.textContent = challenge.code;
                expiryElement.textContent = `Le code expire à ${expiresAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`;
                codePanel.hidden = false;
                checkButton.hidden = false;
                showStatus("Saisis ce code dans le jeu Roblox Omega pour confirmer la liaison.");
            } catch (error) {
                showStatus(error.message || "Impossible de démarrer la liaison Roblox.", true);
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
            try {
                const linked = await refreshStatus();
                if (!linked) {
                    showStatus("La liaison n’a pas encore été confirmée en jeu.");
                }
            } catch (error) {
                showStatus(error.message || "Impossible de vérifier la liaison.", true);
            } finally {
                checkButton.disabled = false;
            }
        });

        refreshStatus().catch(error => {
            showStatus(error.message || "Impossible de charger l’état de la liaison Roblox.", true);
        });
    });
}
