import { apiRequest } from "./utils/api.js";
import { initializeRobloxLink } from "./roblox-link.js";
import { initializeStaffModeration } from "./moderation.js";

const form = document.getElementById("task-form");
const taskList = document.getElementById("task-list");
const message = document.getElementById("staff-message");
const sidebar = document.getElementById("staff-sidebar");
const backdrop = document.getElementById("staff-backdrop");
const statusLabels = { todo: "À faire", in_progress: "En cours", done: "Terminée" };
const sectionTitles = {
    overview: "Vue générale",
    planning: "Planning",
    sanctions: "Sanctions D.C.P",
    team: "Équipe",
    account: "Mon compte"
};
let tasks = [];
let staff = [];
let csrfToken = "";

function setMessage(text, isError = false) {
    message.textContent = text;
    message.classList.toggle("is-error", isError);
}

function setSection(name) {
    document.querySelectorAll(".staff-section").forEach(section => {
        section.hidden = section.id !== `section-${name}`;
    });
    document.querySelectorAll(".sidebar-link").forEach(button => {
        button.classList.toggle("is-active", button.dataset.section === name);
    });
    document.getElementById("page-title").textContent = sectionTitles[name];
    sidebar.classList.remove("is-open");
    backdrop.classList.remove("is-visible");
}

function populateStaffOptions() {
    const assignee = document.getElementById("task-assignee");
    const filter = document.getElementById("filter-assignee");
    assignee.replaceChildren(new Option("Choisir un membre…", ""));
    filter.replaceChildren(new Option("Toute l’équipe", "all"));

    staff.forEach(username => {
        assignee.add(new Option(`@${username}`, username));
        filter.add(new Option(`@${username}`, username));
    });
}

function localDateString(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
}

function filteredTasks() {
    const search = document.getElementById("task-search").value.trim().toLocaleLowerCase("fr");
    const status = document.getElementById("filter-status").value;
    const assignee = document.getElementById("filter-assignee").value;
    const sort = document.getElementById("sort-tasks").value;
    const result = tasks.filter(task =>
        (status === "all" || task.status === status) &&
        (assignee === "all" || task.assignee === assignee) &&
        (!search || `${task.title} ${task.description} ${task.assignee}`.toLocaleLowerCase("fr").includes(search))
    );

    return result.sort((left, right) => {
        if (sort === "priority") {
            return right.priority - left.priority;
        }
        if (sort === "createdAt") {
            return right.createdAt.localeCompare(left.createdAt);
        }
        return (left.dueDate || "9999-12-31").localeCompare(right.dueDate || "9999-12-31");
    });
}

function createTaskCard(task, compact = false) {
    const card = document.createElement("article");
    card.className = `task-card${compact ? " task-card-compact" : ""}`;

    const heading = document.createElement("div");
    heading.className = "task-card-heading";
    const title = document.createElement("h3");
    title.textContent = task.title;
    const state = document.createElement("span");
    state.className = `status-pill status-${task.status}`;
    state.textContent = statusLabels[task.status];
    heading.append(title, state);
    card.append(heading);

    if (task.description) {
        const description = document.createElement("p");
        description.className = "task-description";
        description.textContent = task.description;
        card.append(description);
    }

    const details = document.createElement("div");
    details.className = "task-meta";
    const due = document.createElement("span");
    due.textContent = task.dueDate
        ? `◷ ${new Date(`${task.dueDate}T00:00:00`).toLocaleDateString("fr-FR")}`
        : "◷ Sans échéance";
    const assignee = document.createElement("span");
    assignee.textContent = `@${task.assignee || "non assignée"}`;
    const priority = document.createElement("span");
    priority.className = `priority-pill priority-${task.priority}`;
    priority.textContent = `P${task.priority}`;
    details.append(due, assignee, priority);
    card.append(details);

    if (!compact) {
        const actions = document.createElement("div");
        actions.className = "task-card-actions";
        const edit = document.createElement("button");
        edit.className = "button button-quiet button-small";
        edit.type = "button";
        edit.textContent = "Modifier";
        edit.addEventListener("click", () => editTask(task));

        const toggle = document.createElement("button");
        toggle.className = "button button-quiet button-small";
        toggle.type = "button";
        toggle.textContent = task.status === "done" ? "Rouvrir" : "Terminer";
        toggle.addEventListener("click", () => updateTask(task.id, {
            ...task,
            status: task.status === "done" ? "todo" : "done"
        }));

        const remove = document.createElement("button");
        remove.className = "button button-danger button-small";
        remove.type = "button";
        remove.textContent = "Supprimer";
        remove.addEventListener("click", () => deleteTask(task));
        actions.append(edit, toggle, remove);
        card.append(actions);
    }
    return card;
}

function renderTasks() {
    taskList.replaceChildren();
    const visible = filteredTasks();
    if (!visible.length) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = tasks.length ? "Aucune tâche ne correspond à ces filtres." : "Le planning est vide. Crée la première tâche de l’équipe.";
        taskList.append(empty);
        return;
    }
    visible.forEach(task => taskList.append(createTaskCard(task)));
}

function renderOverview() {
    const today = localDateString();
    const openTasks = tasks.filter(task => task.status !== "done");
    const dueToday = openTasks.filter(task => task.dueDate === today);
    const completed = tasks.filter(task => task.status === "done");
    document.getElementById("stat-open").textContent = openTasks.length;
    document.getElementById("stat-today").textContent = dueToday.length;
    document.getElementById("stat-done").textContent = completed.length;
    document.getElementById("open-task-count").textContent = openTasks.length;

    const priorityTasks = [...openTasks].sort((a, b) =>
        b.priority - a.priority || (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31")
    );
    const overview = document.getElementById("overview-tasks");
    overview.replaceChildren();
    if (!priorityTasks.length) {
        const empty = document.createElement("p");
        empty.className = "empty-state";
        empty.textContent = "Tout est à jour. Ajoute une tâche pour organiser la suite.";
        overview.append(empty);
        return;
    }
    priorityTasks.slice(0, 4).forEach(task => overview.append(createTaskCard(task, true)));
}

function renderTeam() {
    const list = document.getElementById("team-list");
    list.replaceChildren();
    document.getElementById("empty-team").hidden = staff.length > 0;
    staff.forEach(username => {
        const card = document.createElement("article");
        card.className = "team-card";
        const avatar = document.createElement("span");
        avatar.className = "avatar team-avatar";
        avatar.textContent = username.slice(0, 1).toUpperCase();
        const details = document.createElement("div");
        const handle = document.createElement("h3");
        handle.textContent = `@${username}`;
        const role = document.createElement("p");
        role.textContent = "Membre du staff";
        details.append(handle, role);
        card.append(avatar, details);
        list.append(card);
    });
}

function renderAll() {
    renderTasks();
    renderOverview();
    renderTeam();
}

function resetForm() {
    form.reset();
    document.getElementById("task-id").value = "";
    document.getElementById("task-priority").value = "3";
    document.getElementById("task-status").value = "todo";
    document.getElementById("editor-eyebrow").textContent = "NOUVELLE MISSION";
    document.getElementById("editor-title").textContent = "Ajouter une tâche";
    document.getElementById("save-task").textContent = "Créer la tâche ＋";
    document.getElementById("cancel-edit").hidden = true;
    setMessage("");
}

function editTask(task) {
    setSection("planning");
    document.getElementById("task-id").value = task.id;
    document.getElementById("task-title").value = task.title;
    document.getElementById("task-description").value = task.description;
    document.getElementById("task-due-date").value = task.dueDate || "";
    document.getElementById("task-priority").value = String(task.priority);
    document.getElementById("task-assignee").value = task.assignee;
    document.getElementById("task-status").value = task.status;
    document.getElementById("editor-eyebrow").textContent = "MODIFIER LA MISSION";
    document.getElementById("editor-title").textContent = "Mettre à jour la tâche";
    document.getElementById("save-task").textContent = "Enregistrer les changements";
    document.getElementById("cancel-edit").hidden = false;
    document.getElementById("task-title").focus();
}

async function saveTask(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    const taskId = fields.taskId;
    const body = {
        title: fields.title,
        description: fields.description,
        dueDate: fields.dueDate,
        priority: Number(fields.priority),
        assignee: fields.assignee,
        status: fields.status
    };

    try {
        const saved = await apiRequest(taskId ? `/api/tasks/${encodeURIComponent(taskId)}` : "/api/tasks", {
            method: taskId ? "PATCH" : "POST",
            csrfToken,
            body
        });
        if (taskId) {
            tasks = tasks.map(task => task.id === saved.id ? saved : task);
        } else {
            tasks.unshift(saved);
        }
        resetForm();
        renderAll();
        setMessage(taskId ? "La tâche a été mise à jour." : "La tâche a été ajoutée.");
    } catch (error) {
        setMessage(error.message, true);
    }
}

async function updateTask(id, body) {
    try {
        const updated = await apiRequest(`/api/tasks/${encodeURIComponent(id)}`, {
            method: "PATCH",
            csrfToken,
            body
        });
        tasks = tasks.map(task => task.id === id ? updated : task);
        renderAll();
        setMessage("L’état de la tâche a été mis à jour.");
    } catch (error) {
        setMessage(error.message, true);
    }
}

async function deleteTask(task) {
    if (!window.confirm(`Supprimer « ${task.title} » du planning ?`)) {
        return;
    }
    try {
        await apiRequest(`/api/tasks/${encodeURIComponent(task.id)}`, {
            method: "DELETE",
            csrfToken
        });
        tasks = tasks.filter(item => item.id !== task.id);
        renderAll();
        setMessage("La tâche a été supprimée.");
    } catch (error) {
        setMessage(error.message, true);
    }
}

function exportCsv() {
    const rows = [
        ["Tâche", "Description", "Échéance", "Priorité", "Responsable", "État"],
        ...filteredTasks().map(task => [
            task.title,
            task.description,
            task.dueDate || "",
            String(task.priority),
            task.assignee,
            statusLabels[task.status]
        ])
    ];
    const csv = rows.map(row => row.map(value => {
        const safeValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
        return `"${safeValue.replaceAll('"', '""')}"`;
    }).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "omega-planning.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function notifyUpcomingTasks() {
    if (!("Notification" in window) || Notification.permission !== "granted") {
        return;
    }
    const today = localDateString();
    tasks.filter(task => task.status !== "done" && task.dueDate === today).forEach(task => {
        const key = `omega-reminder-${task.id}-${today}`;
        if (sessionStorage.getItem(key)) {
            return;
        }
        new Notification("Échéance aujourd’hui", { body: `${task.title} — @${task.assignee}` });
        sessionStorage.setItem(key, "1");
    });
}

async function initializeStaffArea() {
    try {
        const session = await apiRequest("/api/session");
        if (!session.authenticated) {
            window.location.replace("/login.html");
            return;
        }
        if (session.role !== "staff" || !session.canAccessStaff) {
            window.location.replace("/access.html");
            return;
        }
        csrfToken = session.csrfToken;
        const username = session.user.username || "membre";
        document.getElementById("staff-username").textContent = `@${username}`;
        document.getElementById("staff-avatar").textContent = username.slice(0, 1).toUpperCase();
        document.getElementById("welcome-name").textContent = session.user.displayName || `@${username}`;
        document.getElementById("account-name").textContent = `@${username}`;
        document.getElementById("account-id").textContent = `Identifiant Discord : ${session.user.discordId}`;
        document.getElementById("account-avatar").textContent = username.slice(0, 1).toUpperCase();
        initializeRobloxLink(csrfToken);
        initializeStaffModeration(csrfToken, setMessage);

        const [staffResponse, taskResponse] = await Promise.all([
            apiRequest("/api/staff"),
            apiRequest("/api/tasks")
        ]);
        staff = staffResponse.staff;
        tasks = taskResponse;
        populateStaffOptions();
        renderAll();
        notifyUpcomingTasks();
    } catch (error) {
        setMessage(error.message, true);
    }
}

document.querySelectorAll(".sidebar-link").forEach(button => {
    button.addEventListener("click", () => setSection(button.dataset.section));
});
document.querySelectorAll("[data-open-section]").forEach(button => {
    button.addEventListener("click", () => setSection(button.dataset.openSection));
});
document.getElementById("sidebar-open").addEventListener("click", () => {
    sidebar.classList.add("is-open");
    backdrop.classList.add("is-visible");
});
backdrop.addEventListener("click", () => {
    sidebar.classList.remove("is-open");
    backdrop.classList.remove("is-visible");
});
form.addEventListener("submit", saveTask);
document.getElementById("cancel-edit").addEventListener("click", resetForm);
["task-search", "filter-status", "filter-assignee", "sort-tasks"].forEach(id => {
    document.getElementById(id).addEventListener(id === "task-search" ? "input" : "change", renderTasks);
});
document.getElementById("export-csv").addEventListener("click", exportCsv);

document.getElementById("enable-notifications").addEventListener("click", async () => {
    if (!("Notification" in window)) {
        setMessage("Les notifications ne sont pas prises en charge par ce navigateur.", true);
        return;
    }
    let permission;
    try {
        permission = await Notification.requestPermission();
    } catch (error) {
        setMessage(error.message || "Impossible d’activer les notifications.", true);
        return;
    }
    if (permission !== "granted") {
        setMessage("Autorise les notifications dans les réglages du navigateur.", true);
        return;
    }
    notifyUpcomingTasks();
    setMessage("Les rappels pour les tâches dues aujourd’hui sont activés.");
});

["staff-logout", "account-logout"].forEach(id => {
    document.getElementById(id).addEventListener("click", async () => {
        try {
            await apiRequest("/api/logout", { method: "POST", csrfToken });
            window.location.replace("/login.html");
        } catch (error) {
            setMessage(error.message, true);
        }
    });
});

initializeStaffArea();
