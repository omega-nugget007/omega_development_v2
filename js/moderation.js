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
    return sanction.status === "active" || !sanction.status ? "Active" : "En cours";
}

function createDetail(label, value) {
    const row = document.createElement("p");
    row.className = "moderation-detail";
    row.dataset.detail = label.toLocaleLowerCase("fr-FR");
    const title = document.createElement("strong");
    title.textContent = `${label} : `;
    row.append(title, document.createTextNode(value || "—"));
    return row;
}

function createStatCard(label, value, note, variant = "") {
    const card = document.createElement("article");
    card.className = `moderation-stat${variant ? ` moderation-stat-${variant}` : ""}`;
    const title = document.createElement("span");
    title.textContent = label;
    const count = document.createElement("strong");
    count.textContent = String(value);
    const description = document.createElement("small");
    description.textContent = note;
    card.append(title, count, description);
    return card;
}

function isSanctionActive(sanction) {
    return ["Active", "Permanente", "En cours"].includes(sanctionStatus(sanction));
}

function formatRemaining(expiresAt) {
    const remaining = Number(expiresAt) * 1000 - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) {
        return "Durée écoulée";
    }
    const totalHours = Math.floor(remaining / 3600000);
    const days = Math.floor(totalHours / 24);
    const hours = totalHours % 24;
    const minutes = Math.floor((remaining % 3600000) / 60000);
    if (days) {
        return `${days} j ${hours} h restantes`;
    }
    if (totalHours) {
        return `${totalHours} h ${minutes} min restantes`;
    }
    return `${minutes} min restantes`;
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
    const state = sanctionStatus(sanction);
    const stateClass = {
        Active: "active",
        Permanente: "permanente",
        "En cours": "active",
        "Levée": "levee",
        "Expirée": "expiree"
    }[state];
    if (stateClass) {
        card.classList.add(`moderation-card-${stateClass}`);
    }

    const heading = document.createElement("div");
    heading.className = "moderation-card-heading";
    const title = document.createElement("h3");
    const type = String(sanction.type || "").toLowerCase();
    title.textContent = type === "warning" || type === "warn" ? "Avertissement" :
        sanction.permanent || type === "permban" ? "Bannissement permanent" :
            type === "ban" ? "Bannissement temporaire" : "Sanction D.C.P";
    const status = document.createElement("span");
    status.className = "moderation-status";
    status.textContent = sanctionStatus(sanction);
    heading.append(title, status);
    card.append(heading);

    if (staffView) {
        card.append(createDetail("Joueur", sanction.username ? `@${sanction.username}` : "Roblox"));
        card.append(createDetail("Identifiant Roblox", String(sanction.robloxId || "")));
    }
    const details = document.createElement("div");
    details.className = "moderation-details";
    if (sanction.id) {
        details.append(createDetail("Référence", String(sanction.id)));
    }
    details.append(createDetail("Motif", sanction.reason));
    details.append(createDetail("Émise le", formatDate(sanction.date || sanction.createdAt)));
    details.append(createDetail("Durée", sanction.permanent || type === "permban" ? "Permanente" : sanction.duration || "—"));
    if (sanction.expiresAt) {
        details.append(createDetail(isSanctionActive(sanction) ? "Expire le" : "Expiration prévue", formatDate(sanction.expiresAt)));
        if (isSanctionActive(sanction)) {
            details.append(createDetail("Temps restant", formatRemaining(sanction.expiresAt)));
        }
    }
    details.append(createDetail("Émise par", sanction.staff || sanction.issuedBy || "Équipe D.C.P"));
    if (sanction.revokedAt) {
        details.append(createDetail("Levée le", formatDate(sanction.revokedAt)));
    }
    card.append(details);

    if (appeal) {
        const appealDetails = document.createElement("div");
        appealDetails.className = "moderation-appeal-details";
        const appealStatus = appeal.status === "pending" ? "En attente" :
            appeal.status === "accepted" ? "Acceptée" : appeal.status === "rejected" ? "Refusée" : appeal.status;
        appealDetails.append(createDetail("Contestation", appealStatus));
        if (appeal.createdAt) {
            appealDetails.append(createDetail("Envoyée le", formatDate(appeal.createdAt)));
        }
        if (appeal.message) {
            appealDetails.append(createDetail("Ton message", appeal.message));
        }
        if (appeal.response) {
            appealDetails.append(createDetail("Réponse du staff", appeal.response));
        }
        if (appeal.reviewedAt) {
            appealDetails.append(createDetail("Traitée le", formatDate(appeal.reviewedAt)));
        }
        if (appeal.reviewedBy) {
            appealDetails.append(createDetail("Traitée par", appeal.reviewedBy));
        }
        card.append(appealDetails);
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
    const summary = document.getElementById("player-sanctions-summary");
    const filter = document.getElementById("player-sanctions-filter");
    const refreshButton = document.getElementById("refresh-player-sanctions");
    let sanctions = [];
    let appeals = [];
    let linked = false;

    function render() {
        summary.replaceChildren();
        list.replaceChildren();
        if (!linked) {
            status.textContent = "LIE ton compte Roblox ci-dessus pour consulter tes sanctions D.C.P.";
            return;
        }
        const activeSanctions = sanctions.filter(isSanctionActive);
        const pendingAppeals = appeals.filter(appeal => appeal.status === "pending");
        summary.append(
            createStatCard("Sanctions au dossier", sanctions.length, "Historique complet"),
            createStatCard("Sanctions actives", activeSanctions.length, "En vigueur ou permanentes", activeSanctions.length ? "warning" : "success"),
            createStatCard("Contestations", pendingAppeals.length, "En attente de réponse")
        );

        const visibleSanctions = sanctions.filter(sanction => {
            if (filter.value === "active") {
                return isSanctionActive(sanction);
            }
            if (filter.value === "history") {
                return !isSanctionActive(sanction);
            }
            return true;
        });
        status.textContent = visibleSanctions.length
            ? `${visibleSanctions.length} sanction${visibleSanctions.length === 1 ? "" : "s"} affichée${visibleSanctions.length === 1 ? "" : "s"} sur ${sanctions.length}.`
            : sanctions.length
                ? "Aucune sanction ne correspond à ce filtre."
                : "Aucune sanction D.C.P n’est enregistrée pour ton compte Roblox.";

        visibleSanctions.forEach(sanction => {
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
                        await loadSanctions();
                    } catch (error) {
                        status.textContent = error.message || "Impossible d’envoyer la contestation.";
                        status.classList.add("is-error");
                        button.disabled = false;
                    }
                }
            }));
        });
    }

    async function loadSanctions() {
        status.textContent = "Chargement de tes sanctions…";
        status.classList.remove("is-error");
        refreshButton.disabled = true;
        try {
            const result = await apiRequest("/api/dcp/sanctions/me");
            linked = Boolean(result.linked);
            sanctions = Array.isArray(result.sanctions) ? result.sanctions : [];
            appeals = Array.isArray(result.appeals) ? result.appeals : [];
            render();
        } catch (error) {
            status.textContent = error.message || "Impossible de charger tes sanctions.";
            status.classList.add("is-error");
        } finally {
            refreshButton.disabled = false;
        }
    }

    filter.addEventListener("change", render);
    refreshButton.addEventListener("click", loadSanctions);
    await loadSanctions();
}

export function initializeStaffModeration(csrfToken, setMessage) {
    const form = document.getElementById("staff-sanction-form");
    const formStatus = document.getElementById("staff-sanction-form-status");
    const status = document.getElementById("staff-sanctions-status");
    const sanctionsList = document.getElementById("staff-sanctions-list");
    const appealsList = document.getElementById("staff-appeals-list");
    const summary = document.getElementById("moderation-summary");
    const appealCount = document.getElementById("pending-appeal-count");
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
        const activeSanctions = sanctions.filter(isSanctionActive);
        const permanentSanctions = sanctions.filter(sanction => sanction.permanent || String(sanction.type).toLowerCase() === "permban");
        summary.replaceChildren(
            createStatCard("Sanctions affichées", sanctions.length, "Selon recherche et filtre"),
            createStatCard("Actives", activeSanctions.length, "Actuellement en vigueur", activeSanctions.length ? "warning" : "success"),
            createStatCard("Permanentes", permanentSanctions.length, "Dans les résultats affichés"),
            createStatCard("Contestations en attente", pendingAppeals.length, "À examiner", pendingAppeals.length ? "warning" : "success")
        );
        appealCount.textContent = String(pendingAppeals.length);
        appealCount.hidden = pendingAppeals.length === 0;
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
            if (appeal.sanctionId) {
                card.append(createDetail("Référence sanction", appeal.sanctionId));
            }
            card.append(createDetail("Message", appeal.message));
            card.append(createDetail("Envoyée le", formatDate(appeal.createdAt)));
            if (appeal.sanctionReason) {
                card.append(createDetail("Motif de la sanction", appeal.sanctionReason));
            }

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
                if (
                    decision === "accepted" &&
                    !window.confirm("Accepter cette contestation et lever la sanction associée ?")
                ) {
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
