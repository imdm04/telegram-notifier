const { botManager } = require("../telegram");
const { logNotification } = require("../logger");

async function handleCustom(req, res) {
    try {
        const { message } = req.body;
        const chatIds = req.project ? req.project.chatIds : [];
        const botId = req.project ? req.project.botId : null;

        if (chatIds.length === 0 || !botId) {
            console.warn("No chat IDs or Bot ID found for this project.");
            return res.status(400).json({ error: "Configuration missing" });
        }

        await botManager.sendMessage(botId, chatIds, message || "Custom notification");

        if (req.project) {
            logNotification(req.project.id, {
                type: "CUSTOM",
                message: message || "Custom notification",
                status: "success"
            });
        }

        res.json({ ok: true });
    } catch (err) {
        console.error(err);
        if (req.project) {
            logNotification(req.project.id, {
                type: "CUSTOM",
                message: "Failed to send custom notification",
                status: "failed",
                error: err.message
            });
        }
        res.status(500).json({ error: "Custom webhook failed" });
    }
}

module.exports = { handleCustom };
