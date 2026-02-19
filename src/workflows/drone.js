const { botManager } = require("../telegram");
const { logNotification } = require("../logger");

async function handleDrone(req, res) {
    try {
        const build = req.body;
        const chatIds = req.project ? req.project.chatIds : [];
        const botId = req.project ? req.project.botId : null;

        if (chatIds.length === 0 || !botId) {
            console.warn("No chat IDs or Bot ID found for this project.");
            return res.status(400).json({ error: "Configuration missing" });
        }

        const message =
            `🚀 *Drone Build ${build.status}*\n\n` +
            `*Repo:* ${build.repo?.name}\n` +
            `*Branch:* ${build.build?.branch}\n` +
            `*Commit:* ${build.commit?.sha?.slice(0, 7)}\n` +
            `*Author:* ${build.commit?.author}\n` +
            `🔗 ${build.build?.link}`;

        await botManager.sendMessage(botId, chatIds, message);

        if (req.project) {
            logNotification(req.project.id, {
                type: "DRONE",
                message: `Drone Build ${build.status} - ${build.repo?.name}`,
                status: "success"
            });
        }

        res.json({ ok: true });
    } catch (err) {
        console.error(err);
        if (req.project) {
            logNotification(req.project.id, {
                type: "DRONE",
                message: "Failed to process Drone webhook",
                status: "failed",
                error: err.message
            });
        }
        res.status(500).json({ error: "Failed to process Drone webhook" });
    }
}

module.exports = { handleDrone };
