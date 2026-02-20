const express = require("express");
const path = require("path");
const cors = require("cors");
const { handleGitea } = require("./workflows/gitea");
const { handleDrone } = require("./workflows/drone");
const { handleCustom } = require("./workflows/custom");
const { getProjects, addProject, deleteProject, getChats, getProjectBySecret, getBots, addBot, deleteBot, getSettings, updateSettings } = require("./db");
const { botManager } = require("./telegram");
const { getLogs, logNotification } = require("./logger");
const dotenv = require("dotenv");
dotenv.config();

const app = express();
app.use(express.json());
app.use(cors());

// Subpath Support
const SUBPATH = process.env.SUBPATH || "/";
const router = express.Router();

// Serve Static Files under Subpath
app.use(SUBPATH, express.static(path.join(__dirname, "../public")));

// Initialize Bots
botManager.initialize();

// --- API Routes on Router ---

// Bots
router.get("/api/bots", authenticateToken, (req, res) => {
    res.json(getBots());
});

router.post("/api/bots", authenticateToken, (req, res) => {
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

router.delete("/api/bots/:id", authenticateToken, (req, res) => {
    deleteBot(req.params.id);
    botManager.removeBot(req.params.id);
    res.json({ success: true });
});

// Projects
router.get("/api/projects", authenticateToken, (req, res) => {
    res.json(getProjects());
});

router.post("/api/projects", authenticateToken, (req, res) => {
    const { name, chatIds, botId } = req.body; // Added botId
    if (!name || !chatIds || !Array.isArray(chatIds) || !botId) {
        return res.status(400).json({ error: "Invalid input" });
    }
    const project = addProject(name, chatIds, botId);
    res.json(project);
});

// Delete a project
router.delete("/api/projects/:id", authenticateToken, (req, res) => {
    deleteProject(req.params.id);
    res.json({ success: true });
});

// Get discovered chats
router.get("/api/chats", authenticateToken, (req, res) => {
    res.json(getChats());
});

// --- Settings ---
router.get("/api/settings", authenticateToken, (req, res) => {
    const settings = { ...getSettings() };
    delete settings.password; // Hide password hash
    res.json(settings);
});

router.post("/api/settings", authenticateToken, (req, res) => {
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

router.post("/api/login", (req, res) => {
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

router.get("/api/status", (req, res) => {
    const settings = getSettings();
    res.json({ configured: !!settings.password });
});

router.post("/api/setup", (req, res) => {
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

// Protected Routes (Apply middleware) - ALREADY APPLIED INDIVIDUALLY ABOVE via authenticateToken
// We can remove the blanket app.use() or router.use() if we used the middleware in route definitions.
// In the code above, I used `authenticateToken` in the route definitions (get/post/delete).
// So I will remove the router.use() block that was just commented out explanation.

// --- Logs & Test ---
router.get("/api/projects/:id/logs", authenticateToken, (req, res) => {
    const logs = getLogs(req.params.id);
    res.json(logs);
});

router.post("/api/projects/:id/test", authenticateToken, async (req, res) => {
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

router.post("/webhook/:secret/:source", async (req, res) => {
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

// MOUNT ROUTER
app.use(SUBPATH, router);

const PORT = process.env.PORT || 4000;

app.listen(PORT, () => {
    console.log(`🚀 Telegram notifier running on port ${PORT}${SUBPATH === "/" ? "" : ` at path ${SUBPATH}`}`);
});
