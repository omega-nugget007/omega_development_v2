import { apiRequest } from "./utils/api.js";

function formatDate(value) {
    if (value === null || value === undefined || value === "") {
        return "Date inconnue";
    }

    let date;
    if (typeof value === "number" || /^\d{10,13}$/.test(String(value))) {
        const timestamp = Number(value);
        date = new Date(timestamp < 1000000000000 ? timestamp * 1000 : timestamp);
    } else {
        date = new Date(value);
        if (Number.isNaN(date.getTime()) && /^\d{2}\/\d{2}\/\d{4}/.test(String(value))) {
            const [day, month, year, hour = "00", minute = "00"] = String(value).match(/\d+/g);
            date = new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
        }
    }

    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString("fr-FR");
}

function sanctionStatus(sanction) {
    if (sanction.revokedAt || sanction.status === "revoked" || sanction.active === false) {
        return "Levée";
    }
    if (sanction.expiresAt && Number(sanction.expiresAt) * 1000 <= Date.now()) {
        return "Expirée";
    }
    if (sanction.permanent) {
        return "Permanente";
    }
    return sanction.status === "active" ? "Active" : "En cours";
}

function createDetail(label, value) {
    const row = document.createElement("p");
    const title = document.createElement("strong");
    title.textContent = `${label} : `;
    row.append(title, document.createTextNode(value || "—"));
    return row;
}

function createSanctionCard(sanction, {
    appeal,
    staffView = false,
    onAppeal,
    csrfToken,
    onRefresh,
    onError
} = {}) {
    const card = document.createElement("article");
    card.className = "moderation-card";

    const heading = document.createElement("div");
    heading.className = "moderation-card-heading";
    const title = document.createElement("h3");
    title.textContent = sanction.type === "warning" ? "Avertissement" :
        sanction.permanent ? "Bannissement permanent" : "Bannissement temporaire";
    const status = document.createElement("span");
    status.className = "moderation-status";
    status.textContent = sanctionStatus(sanction);
    heading.append(title, status);
    card.append(heading);

    if (staffView) {
        card.append(createDetail("Joueur", sanction.username ? `@${sanction.username}` : "Roblox"));
        card.append(createDetail("Identifiant Roblox", String(sanction.robloxId || "")));
    }
    card.append(createDetail("Motif", sanction.reason));
    card.append(createDetail("Date", formatDate(sanction.date || sanction.createdAt)));
    card.append(createDetail("Durée", sanction.permanent ? "Permanente" : sanction.duration || "—"));
    if (sanction.expiresAt) {
        card.append(createDetail("Expire le", formatDate(sanction.expiresAt)));
    }
    card.append(createDetail("Émise par", sanction.staff || sanction.issuedBy || "Équipe D.C.P"));

    if (appeal) {
        card.append(createDetail("Contestation", appeal.status === "pending" ? "En attente" :
            appeal.status === "accepted" ? "Acceptée" : "Refusée"));
        if (appeal.message) {
            card.append(createDetail("Ton message", appeal.message));
        }
        if (appeal.response) {
            card.append(createDetail("Réponse du staff", appeal.response));
        }
    } else if (!staffView && sanctionStatus(sanction) !== "Levée" &&
        sanctionStatus(sanction) !== "Expirée" && typeof onAppeal === "function") {
        const form = document.createElement("form");
        form.className = "moderation-appeal-form";
        const label = document.createElement("label");
        label.className = "field";
        label.textContent = "Contester cette sanction";
        const message = document.createElement("textarea");
        message.name = "message";
        message.minLength = 10;
        message.maxLength = 1000;
        message.rows = 3;
        message.required = true;
        message.placeholder = "Explique pourquoi tu souhaites contester cette sanction…";
        label.append(message);
        const button = document.createElement("button");
        button.className = "button button-quiet";
        button.type = "submit";
        button.textContent = "Envoyer la contestation";
        form.append(label, button);
        message.addEventListener("input", () => {
            message.setCustomValidity(
                message.value.trim().length < 10
                    ? "La contestation doit contenir au moins 10 caractères."
                    : ""
            );
        });
        form.addEventListener("submit", event => {
            event.preventDefault();
            const appealMessage = message.value.trim();
            if (appealMessage.length < 10) {
                message.setCustomValidity("La contestation doit contenir au moins 10 caractères.");
                message.reportValidity();
                return;
            }
            onAppeal(sanction, appealMessage, button, form);
        });
        card.append(form);
    }

    if (staffView && sanctionStatus(sanction) !== "Levée" && sanctionStatus(sanction) !== "Expirée") {
        const revokeButton = document.createElement("button");
        revokeButton.className = "button button-quiet";
        revokeButton.type = "button";
        revokeButton.textContent = "Lever la sanction";
        revokeButton.addEventListener("click", async () => {
            const reason = window.prompt("Indique le motif de la levée de sanction :");
            if (!reason || !reason.trim()) {
                return;
            }
            revokeButton.disabled = true;
            try {
                await apiRequest(`/api/staff/dcp/sanctions/${encodeURIComponent(sanction.id)}/revoke`, {
                    method: "POST",
                    csrfToken,
                    body: { reason: reason.trim() }
                });
                await onRefresh();
            } catch (error) {
                onError(error.message || "Impossible de lever cette sanction.", true);
                revokeButton.disabled = false;
            }
        });
        card.append(revokeButton);
    }

    return card;
}

export async function initializePlayerSanctions(csrfToken) {
    const status = document.getElementById("player-sanctions-status");
    const list = document.getElementById("player-sanctions-list");
    try {
        const result = await apiRequest("/api/dcp/sanctions/me");
        if (!result.linked) {
            status.textContent = "LIE ton compte Roblox dans cette page pour consulter tes sanctions D.C.P.";
            return;
        }
        const sanctions = Array.isArray(result.sanctions) ? result.sanctions : [];
        const appeals = Array.isArray(result.appeals) ? result.appeals : [];
        if (!sanctions.length) {
            status.textContent = "Aucune sanction D.C.P n’est enregistrée pour ton compte Roblox.";
            return;
        }

        status.textContent = `${sanctions.length} sanction${sanctions.length > 1 ? "s" : ""} dans ton historique D.C.P.`;
        sanctions.forEach(sanction => {
            const appeal = appeals.find(item => item.sanctionId === sanction.id);
            list.append(createSanctionCard(sanction, {
                appeal,
                csrfToken,
                onAppeal: async (target, message, button, form) => {
                    button.disabled = true;
                    try {
                        await apiRequest("/api/dcp/appeals", {
                            method: "POST",
                            csrfToken,
                            body: { sanctionId: target.id, message }
                        });
                        status.textContent = "Ta contestation a été envoyée à l’équipe D.C.P.";
                        form.replaceWith(document.createTextNode("Contestation envoyée."));
                    } catch (error) {
                        status.textContent = error.message || "Impossible d’envoyer la contestation.";
                        status.classList.add("is-error");
                        button.disabled = false;
                    }
                }
            }));
        });
    } catch (error) {
        status.textContent = error.message || "Impossible de charger tes sanctions.";
        status.classList.add("is-error");
    }
}

function createIdempotencyKey() {
    if (typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }

    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0"));
    return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}

export function initializeStaffModeration(csrfToken, setMessage) {
    const form = document.getElementById("staff-sanction-form");
    const formStatus = document.getElementById("staff-sanction-form-status");
    const status = document.getElementById("staff-sanctions-status");
    const sanctionsList = document.getElementById("staff-sanctions-list");
    const appealsList = document.getElementById("staff-appeals-list");
    const search = document.getElementById("staff-sanction-search");
    const filter = document.getElementById("staff-sanction-filter");
    const refreshButton = document.getElementById("refresh-moderation");
    const typeSelect = form.elements.namedItem("type");
    const durationSelect = form.elements.namedItem("duration");
    let creationLocked = false;

    function syncDurationField() {
        durationSelect.disabled = creationLocked || typeSelect.value !== "ban";
    }

    typeSelect.addEventListener("change", syncDurationField);
    syncDurationField();
    const submitButton = form.querySelector('button[type="submit"]');
    const initialSubmitText = submitButton.textContent.trim();
    let pendingCreation = null;

    function lockCreationFields(locked) {
        creationLocked = locked;
        form.querySelectorAll("input, select, textarea").forEach(field => {
            field.disabled = locked;
        });
        syncDurationField();
    }

    async function refresh() {
        status.textContent = "Chargement des sanctions…";
        status.classList.remove("is-error");
        sanctionsList.replaceChildren();
        appealsList.replaceChildren();
        const baseParams = new URLSearchParams({
            search: search.value.trim(),
            status: filter.value
        });
        const sanctions = [];
        const appeals = [];
        const seenTokens = new Set();
        const seenSanctions = new Set();
        const seenAppeals = new Set();
        let paginationWarning = "";
        let nextPageToken = null;

        do {
            const params = new URLSearchParams(baseParams);
            if (nextPageToken) {
                params.set("nextPageToken", nextPageToken);
            }
            const result = await apiRequest(`/api/staff/dcp/moderation?${params}`);
            if (!Array.isArray(result.sanctions) || !Array.isArray(result.appeals)) {
                throw new Error("Le serveur a renvoyé une page de modération invalide.");
            }
            result.sanctions.forEach(sanction => {
                const key = sanction.id || JSON.stringify(sanction);
                if (!seenSanctions.has(key)) {
                    seenSanctions.add(key);
                    sanctions.push(sanction);
                }
            });
            result.appeals.forEach(appeal => {
                const key = appeal.id || JSON.stringify(appeal);
                if (!seenAppeals.has(key)) {
                    seenAppeals.add(key);
                    appeals.push(appeal);
                }
            });
            nextPageToken = typeof result.nextPageToken === "string" && result.nextPageToken
                ? result.nextPageToken
                : null;
            if (nextPageToken && seenTokens.has(nextPageToken)) {
                paginationWarning = " Le serveur a répété son jeton de pagination; seuls les résultats reçus sont affichés.";
                nextPageToken = null;
                break;
            }
            if (nextPageToken) {
                seenTokens.add(nextPageToken);
            }
        } while (nextPageToken);

        status.textContent = `${sanctions.length} sanction${sanctions.length === 1 ? "" : "s"} trouvée${sanctions.length === 1 ? "" : "s"}.${paginationWarning}`;

        if (!sanctions.length) {
            sanctionsList.textContent = "Aucune sanction ne correspond à ces filtres.";
        } else {
            sanctions.forEach(sanction => sanctionsList.append(createSanctionCard(sanction, {
                staffView: true,
                csrfToken,
                onRefresh: refresh,
                onError: setMessage
            })));
        }

        const pendingAppeals = appeals.filter(appeal => appeal.status === "pending");
        if (!pendingAppeals.length) {
            appealsList.textContent = "Aucune contestation en attente.";
            return;
        }
        pendingAppeals.forEach(appeal => {
            const card = document.createElement("article");
            card.className = "moderation-card";
            const heading = document.createElement("h3");
            heading.textContent = `Contestation de @${appeal.username || "joueur"}`;
            card.append(heading);
            card.append(createDetail("Identifiant Roblox", String(appeal.robloxId || "")));
            card.append(createDetail("Sanction", appeal.sanctionType || "—"));
            card.append(createDetail("Message", appeal.message));
            card.append(createDetail("Envoyée le", formatDate(appeal.createdAt)));

            const reviewForm = document.createElement("form");
            reviewForm.className = "moderation-appeal-form";
            const label = document.createElement("label");
            label.className = "field";
            label.textContent = "Réponse au joueur";
            const response = document.createElement("textarea");
            response.name = "response";
            response.maxLength = 1000;
            response.rows = 2;
            response.required = true;
            response.placeholder = "Explique ta décision…";
            label.append(response);
            const actions = document.createElement("div");
            actions.className = "moderation-actions";
            [["accepted", "Accepter"], ["rejected", "Refuser"]].forEach(([decision, text]) => {
                const button = document.createElement("button");
                button.className = decision === "accepted" ? "button button-primary" : "button button-quiet";
                button.type = "submit";
                button.name = "decision";
                button.value = decision;
                button.textContent = text;
                actions.append(button);
            });
            reviewForm.append(label, actions);
            reviewForm.addEventListener("submit", async event => {
                event.preventDefault();
                const decision = event.submitter?.value;
                const button = event.submitter;
                if (!decision) {
                    return;
                }
                button.disabled = true;
                try {
                    await apiRequest(`/api/staff/dcp/appeals/${encodeURIComponent(appeal.id)}/review`, {
                        method: "POST",
                        csrfToken,
                        body: { decision, response: response.value.trim() }
                    });
                    await refresh();
                    setMessage(`Contestation ${decision === "accepted" ? "acceptée" : "refusée"}.`);
                } catch (error) {
                    setMessage(error.message || "Impossible d’enregistrer la décision.", true);
                    button.disabled = false;
                }
            });
            card.append(reviewForm);
            appealsList.append(card);
        });
    }

    const refreshSafely = () => refresh().catch(error => {
        status.textContent = error.message || "Impossible d’actualiser la modération.";
        status.classList.add("is-error");
    });

    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (!form.reportValidity()) {
            return;
        }
        if (!pendingCreation) {
            const values = new FormData(form);
            const type = String(values.get("type"));
            const duration = String(values.get("duration"));
            const targetId = String(values.get("robloxId")).trim();
            if (type === "ban" && !window.confirm(`Confirmer le bannissement du compte Roblox ${targetId} ?`)) {
                return;
            }
            pendingCreation = {
                key: createIdempotencyKey(),
                body: {
                    robloxId: targetId,
                    type,
                    durationSeconds: type !== "ban" || duration === "permanent" ? null : Number(duration),
                    permanent: type === "ban" && duration === "permanent",
                    reason: String(values.get("reason")).trim()
                }
            };
        }
        submitButton.disabled = true;
        lockCreationFields(true);
        submitButton.textContent = "Enregistrement…";
        formStatus.textContent = "Enregistrement de la sanction…";
        formStatus.classList.remove("is-error");
        try {
            const result = await apiRequest("/api/staff/dcp/sanctions", {
                method: "POST",
                csrfToken,
                headers: { "Idempotency-Key": pendingCreation.key },
                body: pendingCreation.body
            });
            if (result?.partial === true || result?.indexSynced === false) {
                submitButton.textContent = "Reprendre la synchronisation";
                formStatus.textContent = "La sanction est enregistrée, mais l’index reste à synchroniser. Réessaie pour reprendre sans créer de doublon.";
                return;
            }
            pendingCreation = null;
            form.reset();
            lockCreationFields(false);
            syncDurationField();
            submitButton.textContent = initialSubmitText;
            formStatus.textContent = "Sanction enregistrée.";
            refreshSafely();
        } catch (error) {
            formStatus.textContent = error.message || "Impossible d’enregistrer la sanction.";
            formStatus.classList.add("is-error");
            submitButton.textContent = "Réessayer sans doublon";
        } finally {
            submitButton.disabled = false;
        }
    });

    let searchTimer;
    search.addEventListener("input", () => {
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(refreshSafely, 300);
    });
    filter.addEventListener("change", refreshSafely);
    refreshButton.addEventListener("click", refreshSafely);
    refreshSafely();
}
