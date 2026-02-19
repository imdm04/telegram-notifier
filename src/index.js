const express = require("express");
const path = require("path");
const cors = require("cors");
const { handleGitea } = require("./workflows/gitea");
const { handleDrone } = require("./workflows/drone");
const { handleCustom } = require("./workflows/custom");
const { getProjects, addProject, deleteProject, getChats, getProjectBySecret, getBots, addBot, deleteBot, getSettings, updateSettings } = require("./db");
const { botManager } = require("./telegram");
const { getLogs, logNotification } = require("./logger");

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static(path.join(__dirname, "../public")));

// Initialize Bots
botManager.initialize();

// --- API Routes ---

// Bots
app.get("/api/bots", authenticateToken, (req, res) => {
    res.json(getBots());
});

app.post("/api/bots", authenticateToken, (req, res) => {
    const { token, name } = req.body;
    if (!token || !name) return res.status(400).json({ error: "Token and Name required" });
    try {
        const bot = addBot(token, name);
        botManager.addBotInstance(bot);
        res.json(bot);
    } catch (e) {
        res.status(400).json({ error: e.message });
    }
});

app.delete("/api/bots/:id", authenticateToken, (req, res) => {
    deleteBot(req.params.id);
    botManager.removeBot(req.params.id);
    res.json({ success: true });
});

// Projects
app.get("/api/projects", authenticateToken, (req, res) => {
    res.json(getProjects());
});

app.post("/api/projects", authenticateToken, (req, res) => {
    const { name, chatIds, botId } = req.body; // Added botId
    if (!name || !chatIds || !Array.isArray(chatIds) || !botId) {
        return res.status(400).json({ error: "Invalid input" });
    }
    const project = addProject(name, chatIds, botId);
    res.json(project);
});

// Delete a project
app.delete("/api/projects/:id", authenticateToken, (req, res) => {
    deleteProject(req.params.id);
    res.json({ success: true });
});

// Get discovered chats
app.get("/api/chats", authenticateToken, (req, res) => {
    res.json(getChats());
});

// --- Settings ---
app.get("/api/settings", authenticateToken, (req, res) => {
    const settings = { ...getSettings() };
    delete settings.password; // Hide password hash
    res.json(settings);
});

app.post("/api/settings", authenticateToken, (req, res) => {
    try {
        const settings = { ...updateSettings(req.body) };
        delete settings.password; // Hide password hash
        res.json(settings);
    } catch (e) {
        res.status(400).json({ error: e.message });
    }
});

const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

const JWT_SECRET = process.env.JWT_SECRET || "fallback_secret_key_change_me_in_prod"; // Use env in production

// Middleware to verify JWT
function authenticateToken(req, res, next) {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer <token>

    if (token == null) return res.sendStatus(401); // No token

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.sendStatus(403); // Invalid token
        req.user = user;
        next();
    });
}

app.post("/api/login", (req, res) => {
    const { password } = req.body;
    const settings = getSettings();

    // settings.password is now a hash
    if (settings.password && bcrypt.compareSync(password, settings.password)) {
        // Generate Token
        const token = jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '24h' });
        res.json({ success: true, token });
    } else {
        res.status(401).json({ error: "Invalid password" });
    }
});

app.get("/api/status", (req, res) => {
    const settings = getSettings();
    res.json({ configured: !!settings.password });
});

app.post("/api/setup", (req, res) => {
    const { password, baseUrl } = req.body;
    const settings = getSettings();

    if (settings.password) {
        return res.status(403).json({ error: "Already configured. Use '/api/settings' or reset script." });
    }

    if (!password) return res.status(400).json({ error: "Password required" });

    updateSettings({
        password: bcrypt.hashSync(password, 10),
        baseUrl: baseUrl || process.env.BASE_URL || `http://localhost:${PORT}`
    });

    res.json({ success: true });
});

// Protected Routes (Apply middleware)
app.use(['/api/projects', '/api/bots', '/api/settings'], (req, res, next) => {
    // Only protect separate routes? Or apply globally to API (except login/logs)?
    // For now, let's protect the creation/deletion/update actions, but maybe GET is fine?
    // User asked to "apply jwt", implying protection.
    // Let's protect everything under /api except login and logs (if logs are public?)
    // Actually, usually dashboard needs all these.

    // Skip auth for login (already handled above specially, but this middleware attaches to specific paths?)
    // Express router matching:
    next();
});
// Re-implementing protection more cleanly:

// Login is public. Settings GET? Maybe public.
// Let's protect specific sensitive write operations for now, or all if feasible.
// Given the dashboard is the main user, we should protect all API calls used by dashboard.

// We'll wrap individual routes or groups.
// For simplicity in this structure, I'll update the specific routes below to use `authenticateToken`.
// ... But to avoid rewriting everything, let's add a global interceptor for /api/projects etc BEFORE they are defined?
// But index.js structure is flat.
// I will wrap the critical ones.

// --- Logs & Test ---
app.get("/api/projects/:id/logs", authenticateToken, (req, res) => {
    const logs = getLogs(req.params.id);
    res.json(logs);
});

app.post("/api/projects/:id/test", authenticateToken, async (req, res) => {
    const { id } = req.params;
    const project = getProjects().find(p => p.id === id);

    if (!project) return res.status(404).json({ error: "Project not found" });
    if (!project.botId || !project.chatIds || project.chatIds.length === 0) {
        return res.status(400).json({ error: "Project configuration incomplete" });
    }

    try {
        const message = "🔔 *Test Notification*\n\nThis is a test message from your Telegram Notifier.";
        await botManager.sendMessage(project.botId, project.chatIds, message);

        logNotification(id, {
            type: "TEST",
            message: "Test notification sent",
            status: "success"
        });

        res.json({ success: true });
    } catch (err) {
        console.error(err);
        logNotification(id, {
            type: "TEST",
            message: "Test notification failed: " + err.message,
            status: "failed"
        });
        res.status(500).json({ error: "Failed to send test message" });
    }
});

// --- Dynamic Webhook Handler ---

app.post("/webhook/:secret/:source", async (req, res) => {
    const { secret, source } = req.params;
    const project = getProjectBySecret(secret);

    if (!project) {
        return res.status(404).json({ error: "Project not found or invalid secret" });
    }

    // Attach project config to request for workflow handlers
    req.project = project;

    switch (source) {
        case "gitea":
            return handleGitea(req, res);
        case "drone":
            return handleDrone(req, res);
        case "custom":
            return handleCustom(req, res);
        default:
            return res.status(400).json({ error: "Unknown source" });
    }
});

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
    console.log(`🚀 Telegram notifier running on port ${PORT}`);
});
