const API_URL = ""; // Relative path

// State
let chats = [];
let projects = [];
let bots = [];
let settings = { baseUrl: window.location.origin };
let currentView = "dashboard";
let currentProjectId = null;

// DOM Elements
const views = {
    dashboard: document.getElementById("view-dashboard"),
    bots: document.getElementById("view-bots"),
    chats: document.getElementById("view-chats"),
    settings: document.getElementById("view-settings"),
    projectDetails: document.getElementById("view-project-details")
};

const navItems = document.querySelectorAll(".nav-item");
const sidebarProjects = document.getElementById("sidebar-projects");

// Dashboard Elements
const projectGrid = document.getElementById("project-grid");
const statProjects = document.getElementById("stat-projects");
const statBots = document.getElementById("stat-bots");
const statChats = document.getElementById("stat-chats");

// Project Detail Elements
const detailProjectName = document.getElementById("detail-project-name");
const detailProjectBot = document.getElementById("detail-project-bot");
const detailProjectChats = document.getElementById("detail-project-chats");
const urlGitea = document.getElementById("url-gitea");
const urlDrone = document.getElementById("url-drone");
const urlCustom = document.getElementById("url-custom");
const detailProjectLogs = document.getElementById("detail-project-logs");

// Settings Elements
const inputSettingsBaseUrl = document.getElementById("input-settings-baseurl");

// Modal Elements
const modalNewProject = document.getElementById("modal-new-project");
const selectProjectBot = document.getElementById("select-project-bot");
const modalChatSelection = document.getElementById("modal-chat-selection");

// Init
document.addEventListener("DOMContentLoaded", () => {
    checkConfiguration();
});

async function checkConfiguration() {
    try {
        const res = await fetch(`${API_URL}/api/status`);
        const data = await res.json();

        if (!data.configured) {
            document.getElementById("view-setup").classList.remove("hidden");
            document.getElementById("view-login").classList.add("hidden");
            document.getElementById("app-main").classList.add("hidden");
            setupSetupListener();
        } else {
            checkSession();
        }
    } catch (err) {
        console.error("Failed to check status", err);
    }
}

function setupSetupListener() {
    document.getElementById("setup-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const password = document.getElementById("setup-password").value;
        const baseUrl = document.getElementById("setup-baseurl").value;

        try {
            const res = await fetch(`${API_URL}/api/setup`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ password, baseUrl })
            });
            const data = await res.json();

            if (data.success) {
                alert("Setup complete! Please login.");
                location.reload();
            } else {
                alert("Setup failed: " + data.error);
            }
        } catch (err) {
            alert("Error during setup");
        }
    });
}

function checkSession() {
    const token = localStorage.getItem("authToken");
    if (token) {
        document.getElementById("view-setup").classList.add("hidden");
        document.getElementById("view-login").classList.add("hidden");
        document.getElementById("app-main").classList.remove("hidden");
        initApp();
    } else {
        document.getElementById("view-setup").classList.add("hidden");
        document.getElementById("view-login").classList.remove("hidden");
        document.getElementById("app-main").classList.add("hidden");
        setupLoginListener();
    }
}

function setupLoginListener() {
    document.getElementById("login-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const password = document.getElementById("input-password").value;
        try {
            const res = await fetch(`${API_URL}/api/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ password })
            });
            const data = await res.json();

            if (data.success && data.token) {
                localStorage.setItem("authToken", data.token);
                checkSession();
            } else {
                alert("Invalid password");
            }
        } catch (err) {
            alert("Login failed");
        }
    });
}

function initApp() {
    fetchSettings();
    fetchBots();
    fetchChats();
    fetchProjects();

    setupNavigation();
    setupEventListeners();
}

function setupNavigation() {
    navItems.forEach(item => {
        item.addEventListener("click", (e) => {
            e.preventDefault();
            const tab = item.dataset.tab;
            if (tab) switchView(tab);
        });
    });
}

function switchView(viewName) {
    currentView = viewName;

    // Update Sidebar
    navItems.forEach(item => {
        if (item.dataset.tab === viewName) item.classList.add("active");
        else item.classList.remove("active");
    });

    // Update Main Content
    Object.keys(views).forEach(key => {
        if (key === viewName) views[key].classList.add("active");
        else views[key].classList.remove("active");
    });

    // Refresh data based on view
    if (viewName === 'bots') fetchBots();
    if (viewName === 'chats') fetchChats();
    if (viewName === 'dashboard') fetchProjects();
    if (viewName === 'settings') fetchSettings();
}

function setupEventListeners() {
    // Buttons
    document.getElementById("btn-new-project").addEventListener("click", openNewProjectModal);
    document.getElementById("btn-new-project-sidebar").addEventListener("click", openNewProjectModal);

    document.getElementById("btn-add-bot").addEventListener("click", addBot);
    document.getElementById("refresh-chats").addEventListener("click", fetchChats);
    document.getElementById("btn-save-settings").addEventListener("click", saveSettings);

    // Modal
    document.querySelector(".btn-close-modal").addEventListener("click", closeNewProjectModal);
    document.querySelector(".btn-cancel-modal").addEventListener("click", closeNewProjectModal);
    document.getElementById("btn-create-project").addEventListener("click", createProject);
    selectProjectBot.addEventListener("change", handleBotSelectionChange);

    // Project Details Actions
    document.getElementById("btn-project-delete").addEventListener("click", () => deleteProject(currentProjectId));
    document.getElementById("btn-project-test").addEventListener("click", () => sendTestNotification(currentProjectId));

    // Copy Buttons
    document.querySelectorAll(".btn-copy").forEach(btn => {
        btn.addEventListener("click", () => {
            const targetId = btn.dataset.target;
            const input = document.getElementById(targetId);
            input.select();
            document.execCommand("copy");

            // Visual feedback
            const originalIcon = btn.innerHTML;
            btn.innerHTML = '<i class="fa-solid fa-check"></i>';
            setTimeout(() => btn.innerHTML = originalIcon, 1500);
        });
    });
}

// --- API Calls ---

async function apiFetch(url, options = {}) {
    const token = localStorage.getItem("authToken");
    const headers = {
        ...options.headers,
        "Authorization": `Bearer ${token}`
    };

    const res = await fetch(url, { ...options, headers });

    if (res.status === 401 || res.status === 403) {
        // Token expired or invalid
        localStorage.removeItem("authToken");
        checkSession();
        throw new Error("Session expired");
    }

    return res;
}

async function fetchSettings() {
    try {
        const res = await apiFetch(`${API_URL}/api/settings`);
        settings = await res.json();
        inputSettingsBaseUrl.value = settings.baseUrl;
    } catch (err) {
        console.error("Failed to fetch settings", err);
    }
}

async function saveSettings() {
    const newBaseUrl = inputSettingsBaseUrl.value.trim();
    if (!newBaseUrl) return alert("Base URL cannot be empty");

    try {
        const res = await apiFetch(`${API_URL}/api/settings`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ baseUrl: newBaseUrl })
        });
        settings = await res.json();
        alert("Settings saved!");
    } catch (err) {
        alert("Failed to save settings");
    }
}

async function fetchBots() {
    const listEl = document.getElementById("bot-list");
    listEl.innerHTML = '<div class="loading">Loading bots...</div>';
    try {
        const res = await apiFetch(`${API_URL}/api/bots`);
        bots = await res.json();
        renderBots();
        updateStats();
    } catch (err) {
        listEl.innerHTML = '<div class="error">Failed to load bots</div>';
    }
}

async function fetchChats() {
    const listEl = document.getElementById("chat-list");
    listEl.innerHTML = '<div class="loading">Loading chats...</div>';
    try {
        const res = await apiFetch(`${API_URL}/api/chats`);
        chats = await res.json();
        renderChats();
        updateStats();
    } catch (err) {
        listEl.innerHTML = '<div class="error">Failed to load chats</div>';
    }
}

async function fetchProjects() {
    projectGrid.innerHTML = '<div class="loading">Loading projects...</div>';
    sidebarProjects.innerHTML = '<div class="loading">...</div>';
    try {
        const res = await apiFetch(`${API_URL}/api/projects`);
        projects = await res.json();
        renderProjects();
        renderSidebarProjects();
        updateStats();
    } catch (err) {
        projectGrid.innerHTML = '<div class="error">Failed to load projects</div>';
        console.error(err);
    }
}

// --- Logic & Rendering ---

function updateStats() {
    statProjects.textContent = projects.length;
    statBots.textContent = bots.length;
    statChats.textContent = chats.length;
}

function renderBots() {
    const listEl = document.getElementById("bot-list");
    if (bots.length === 0) {
        listEl.innerHTML = '<div class="empty">No bots added.</div>';
        return;
    }
    listEl.innerHTML = bots.map(bot => `
        <div class="chat-card">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                <strong>${bot.name}</strong>
                <span style="font-size:0.8em; color:var(--primary); background:rgba(92, 221, 139, 0.1); padding:2px 6px; border-radius:4px;">${bot.status}</span>
            </div>
            <div style="font-size:0.8em; color:#666; font-family:monospace; margin-bottom:10px;">${bot.token.substring(0, 10)}...</div>
            <button class="btn-danger" style="padding:5px 10px; font-size:12px;" onclick="deleteBot('${bot.id}')">Remove</button>
        </div>
    `).join("");
}

function renderChats() {
    const listEl = document.getElementById("chat-list");
    if (chats.length === 0) {
        listEl.innerHTML = '<div class="empty">No chats detected. Send a message to your bot!</div>';
        return;
    }
    listEl.innerHTML = chats.map(chat => {
        const bot = bots.find(b => b.id === chat.botId);
        const botName = bot ? bot.name : "Unknown Bot";
        return `
        <div class="chat-card">
            <span class="type" style="font-size:10px; text-transform:uppercase; background:#eee; padding:2px 5px; border-radius:3px;">${chat.type}</span>
            <div style="font-size:0.8em; color:#888; margin-top:5px;">via ${botName}</div>
            <strong style="font-size:1.1em; display:block; margin:5px 0;">${chat.title || "Unknown"}</strong>
            <span style="font-family:monospace; color:var(--primary); font-size:0.9em;">${chat.id}</span>
        </div>
    `}).join("");
}

function renderProjects() {
    if (projects.length === 0) {
        projectGrid.innerHTML = '<div class="empty">No projects found. Create one to get started!</div>';
        return;
    }

    projectGrid.innerHTML = projects.map(proj => {
        const bot = bots.find(b => b.id === proj.botId);
        const botName = bot ? bot.name : "Unknown Bot";
        return `
        <div class="project-card" onclick="openProjectDetails('${proj.id}')">
            <h3>${proj.name}</h3>
            <div class="project-meta"><i class="fa-solid fa-robot"></i> ${botName}</div>
            <div class="project-meta"><i class="fa-solid fa-comments"></i> ${proj.chatIds.length} Chat(s)</div>
        </div>
        `;
    }).join("");
}

function renderSidebarProjects() {
    if (projects.length === 0) {
        sidebarProjects.innerHTML = '<div style="padding:10px 20px; font-size:0.9em; color:#666;">No projects</div>';
        return;
    }
    sidebarProjects.innerHTML = projects.map(proj => `
        <a href="#" class="nav-item" onclick="openProjectDetails('${proj.id}')">
            <i class="fa-solid fa-folder"></i> ${proj.name}
        </a>
    `).join("");
}

// --- Project Details ---

async function openProjectDetails(projectId) {
    const project = projects.find(p => p.id === projectId);
    if (!project) return;

    currentProjectId = projectId;

    // UI Updates
    detailProjectName.textContent = project.name;

    const bot = bots.find(b => b.id === project.botId);
    detailProjectBot.textContent = bot ? bot.name : "Unknown Bot";

    const chatNames = project.chatIds.map(id => {
        const c = chats.find(ch => ch.id == id && ch.botId === project.botId);
        return c ? (c.title || id) : id;
    }).join(", ");
    detailProjectChats.textContent = chatNames;

    // Webhooks
    const baseUrl = settings.baseUrl || window.location.origin;
    urlGitea.value = `${baseUrl}/webhook/${project.secret}/gitea`;
    urlDrone.value = `${baseUrl}/webhook/${project.secret}/drone`;
    urlCustom.value = `${baseUrl}/webhook/${project.secret}/custom`;

    // Switch View
    // Deactivate all sidebar items
    navItems.forEach(item => item.classList.remove("active"));

    // Switch main view
    Object.keys(views).forEach(key => views[key].classList.remove("active"));
    views.projectDetails.classList.add("active");

    // Fetch Logs
    fetchLogs(projectId);
}

async function fetchLogs(projectId) {
    detailProjectLogs.innerHTML = '<div class="loading">Loading logs...</div>';
    try {
        const res = await apiFetch(`${API_URL}/api/projects/${projectId}/logs`);
        const logs = await res.json();
        renderLogs(logs);
    } catch (err) {
        detailProjectLogs.innerHTML = '<div class="error">Failed to load logs</div>';
    }
}

function renderLogs(logs) {
    if (logs.length === 0) {
        detailProjectLogs.innerHTML = '<div class="empty">No logs found.</div>';
        return;
    }
    detailProjectLogs.innerHTML = logs.map(log => `
        <div class="log-entry">
            <div class="log-time">${new Date(log.timestamp).toLocaleString()}</div>
            <div class="log-status ${log.status}">${log.status.toUpperCase()}</div>
            <div class="log-message">${log.message}</div>
        </div>
    `).join("");
}

// --- Actions ---

async function sendTestNotification(projectId) {
    const btn = document.getElementById("btn-project-test");
    const originalText = btn.innerHTML;
    btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';
    btn.disabled = true;

    try {
        const res = await apiFetch(`${API_URL}/api/projects/${projectId}/test`, { method: "POST" });
        if (res.ok) {
            alert("Test notification sent!");
            fetchLogs(projectId); // Refresh logs
        } else {
            const data = await res.json();
            alert("Failed: " + data.error);
        }
    } catch (err) {
        alert("Error sending test notification");
    } finally {
        btn.innerHTML = originalText;
        btn.disabled = false;
    }
}

async function addBot() {
    const tokenInput = document.getElementById("input-bot-token");
    const nameInput = document.getElementById("input-bot-name");
    const token = tokenInput.value.trim();
    const name = nameInput.value.trim();

    if (!token || !name) return alert("Token and Name required");

    try {
        const res = await apiFetch(`${API_URL}/api/bots`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token, name })
        });

        if (res.ok) {
            fetchBots();
            tokenInput.value = "";
            nameInput.value = "";
        } else {
            const data = await res.json();
            alert("Failed: " + data.error);
        }
    } catch (err) {
        alert("Error adding bot");
    }
}

async function deleteBot(id) {
    if (!confirm("Are you sure? This will stop the bot.")) return;
    try {
        await apiFetch(`${API_URL}/api/bots/${id}`, { method: "DELETE" });
        fetchBots();
    } catch (err) {
        alert("Error deleting bot");
    }
}

async function createProject() {
    const nameInput = document.getElementById("input-project-name");
    const name = nameInput.value.trim();
    const botId = selectProjectBot.value;

    // Get selected chat IDs
    const selectedChats = Array.from(document.querySelectorAll("input[name='modal-chat']:checked"))
        .map(cb => parseInt(cb.value));

    if (!name) return alert("Please enter a project name");
    if (!botId) return alert("Please select a bot");
    if (selectedChats.length === 0) return alert("Please select at least one chat");

    try {
        const res = await apiFetch(`${API_URL}/api/projects`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, chatIds: selectedChats, botId })
        });

        if (res.ok) {
            closeNewProjectModal();
            fetchProjects();
            nameInput.value = "";
        } else {
            alert("Failed to create project");
        }
    } catch (err) {
        alert("Error creating project");
    }
}

async function deleteProject(id) {
    if (!confirm("Are you sure? This cannot be undone.")) return;
    try {
        await apiFetch(`${API_URL}/api/projects/${id}`, { method: "DELETE" });
        switchView("dashboard");
    } catch (err) {
        alert("Error deleting project");
    }
}


// --- Modal Utils ---

function openNewProjectModal() {
    modalNewProject.classList.remove("hidden");

    // Populate Bot Select
    selectProjectBot.innerHTML = '<option value="">-- Select a Bot --</option>' +
        bots.map(b => `<option value="${b.id}">${b.name}</option>`).join("");

    modalChatSelection.innerHTML = '<div class="placeholder-text">Please select a bot first</div>';
}

function closeNewProjectModal() {
    modalNewProject.classList.add("hidden");
}

function handleBotSelectionChange() {
    const botId = selectProjectBot.value;
    if (!botId) {
        modalChatSelection.innerHTML = '<div class="placeholder-text">Please select a bot first</div>';
        return;
    }

    const botChats = chats.filter(c => c.botId === botId);

    if (botChats.length === 0) {
        modalChatSelection.innerHTML = '<div class="placeholder-text">No chats detected for this bot. Send it a message first!</div>';
    } else {
        modalChatSelection.innerHTML = botChats.map(chat => `
            <label class="checkbox-item">
                <input type="checkbox" name="modal-chat" value="${chat.id}">
                ${chat.title || "Unknown"} (${chat.type})
            </label>
        `).join("");
    }
}
