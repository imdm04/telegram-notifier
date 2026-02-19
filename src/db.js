const fs = require("fs");
const path = require("path");
const { v4: uuidv4 } = require("uuid");

const DB_FILE = path.join(__dirname, "../db.json");

// Initialize DB if not exists
if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ projects: [], chats: [], bots: [] }, null, 2));
}

const bcrypt = require("bcryptjs");

// ... imports

function readDB() {
    const data = JSON.parse(fs.readFileSync(DB_FILE, "utf-8"));
    if (!data.bots) data.bots = []; // Migration for existing DB

    // Ensure settings exist
    if (!data.settings) {
        data.settings = {
            baseUrl: process.env.BASE_URL || "http://localhost:4000"
            // password: "admin" // REMOVED: Force setup
        };
    }

    // Handle migration if needed, but for public release we trust the setup flow
    /* 
    if (data.settings.password && !data.settings.password.startsWith("$2")) {
        // ... migration logic preserved if user upgrades from old version ... 
    }
    */
    // We keep the migration logic below just in case, but new DBs won't have password.

    // Auto-migrate plain text password to hash
    if (data.settings.password && !data.settings.password.startsWith("$2")) {
        console.log("Migrating plain text password to bcrypt hash...");
        data.settings.password = bcrypt.hashSync(data.settings.password, 10);
        fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
    }

    return data;
}

function writeDB(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// Projects
function getProjects() {
    return readDB().projects;
}

function addProject(name, chatIds, botId) {
    const db = readDB();
    const newProject = {
        id: uuidv4(),
        name,
        botId, // Associated Bot ID
        secret: uuidv4(), // Unique secret for webhook URL
        chatIds, // Array of chat IDs
        createdAt: new Date().toISOString()
    };
    db.projects.push(newProject);
    writeDB(db);
    return newProject;
}

function deleteProject(id) {
    const db = readDB();
    db.projects = db.projects.filter(p => p.id !== id);
    writeDB(db);
}

function getProjectBySecret(secret) {
    const db = readDB();
    return db.projects.find(p => p.secret === secret);
}

// Bots
function getBots() {
    return readDB().bots;
}

function getBotById(id) {
    return readDB().bots.find(b => b.id === id);
}

function addBot(token, name) {
    const db = readDB();
    // Check if token already exists
    if (db.bots.find(b => b.token === token)) {
        throw new Error("Bot with this token already exists");
    }
    const newBot = {
        id: uuidv4(),
        token,
        name,
        createdAt: new Date().toISOString(),
        status: "active"
    };
    db.bots.push(newBot);
    writeDB(db);
    return newBot;
}

function deleteBot(id) {
    const db = readDB();
    db.bots = db.bots.filter(b => b.id !== id);
    // Also remove associated chats and projects? Or keep them orphaned?
    // For now, let's keep them but they won't work.
    writeDB(db);
}

// Chats
function getChats() {
    return readDB().chats;
}

function addChat(id, title, type, botId) {
    const db = readDB();
    // Unique by ID AND BotID (the same user can start multiple bots)
    const existing = db.chats.find(c => c.id === id && c.botId === botId);

    if (!existing) {
        db.chats.push({
            id,
            title,
            type,
            botId,
            lastActive: new Date().toISOString()
        });
        writeDB(db);
    } else {
        // Update last active
        existing.lastActive = new Date().toISOString();
        if (title) existing.title = title;
        writeDB(db);
    }
}

// Settings
function getSettings() {
    const settings = readDB().settings || { baseUrl: process.env.BASE_URL || "http://localhost:4000" };
    // if (!settings.password) settings.password = "admin"; // REMOVED: No default password
    return settings;
}

function updateSettings(newSettings) {
    const db = readDB();

    // Check if password is being updated
    if (newSettings.password && newSettings.password !== db.settings.password) {
        // Only hash if it's not already hashed (though usually UI sends plain text)
        // We assume UI sends plain text for new password
        newSettings.password = bcrypt.hashSync(newSettings.password, 10);
    }

    db.settings = { ...db.settings, ...newSettings };
    writeDB(db);
    return db.settings;
}

module.exports = {
    getProjects,
    addProject,
    deleteProject,
    getProjectBySecret,
    getChats,
    addChat,
    getBots,
    getBotById,
    addBot,
    addBot,
    deleteBot,
    getSettings,
    updateSettings
};
