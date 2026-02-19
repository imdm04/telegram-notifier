const fs = require('fs');
const path = require('path');

const LOGS_DIR = path.join(__dirname, '../logs');

// Ensure logs directory exists
if (!fs.existsSync(LOGS_DIR)) {
    fs.mkdirSync(LOGS_DIR);
}

function getLogFilePath(projectId) {
    return path.join(LOGS_DIR, `${projectId}.json`);
}

function logNotification(projectId, data) {
    const filePath = getLogFilePath(projectId);
    let logs = [];

    if (fs.existsSync(filePath)) {
        try {
            const content = fs.readFileSync(filePath, 'utf-8');
            logs = JSON.parse(content);
        } catch (err) {
            console.error(`Error reading logs for project ${projectId}:`, err);
            logs = [];
        }
    }

    // Add new log entry
    const newLog = {
        id: Date.now(),
        timestamp: new Date().toISOString(),
        ...data
    };

    logs.unshift(newLog); // Add to beginning

    // Keep only last 50 logs
    if (logs.length > 50) {
        logs = logs.slice(0, 50);
    }

    try {
        fs.writeFileSync(filePath, JSON.stringify(logs, null, 2));
    } catch (err) {
        console.error(`Error writing logs for project ${projectId}:`, err);
    }
}

function getLogs(projectId) {
    const filePath = getLogFilePath(projectId);
    if (!fs.existsSync(filePath)) {
        return [];
    }
    try {
        const content = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(content);
    } catch (err) {
        console.error(`Error reading logs for project ${projectId}:`, err);
        return [];
    }
}

module.exports = {
    logNotification,
    getLogs
};
