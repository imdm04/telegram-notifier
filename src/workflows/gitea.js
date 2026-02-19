const { botManager } = require("../telegram");
const { logNotification } = require("../logger");

async function handleGitea(req, res) {
    try {
        const event = req.headers["x-gitea-event"];
        const data = req.body;
        const chatIds = req.project ? req.project.chatIds : [];
        const botId = req.project ? req.project.botId : null;

        if (chatIds.length === 0 || !botId) {
            console.warn("No chat IDs or Bot ID found for this project.");
            return res.status(400).json({ error: "Configuration missing" });
        }

        let message = "";

        if (event === "pull_request") {
            const action = data.action;
            const pr = data.pull_request;

            message =
                `🔀 *Gitea Pull Request ${action}*\n\n` +
                `*Repo:* ${data.repository.full_name}\n` +
                `*Title:* ${pr.title}\n` +
                `*Author:* ${pr.user.login}\n` +
                `*URL:* ${pr.html_url}`;
        } else {
            message = `📦 Gitea event received: ${event}`;
        }

        await botManager.sendMessage(botId, chatIds, message);

        if (req.project) {
            logNotification(req.project.id, {
                type: "GITEA",
                message: `Gitea event: ${event}`,
                status: "success"
            });
        }

        res.json({ ok: true });
    } catch (err) {
        console.error(err);
        if (req.project) {
            logNotification(req.project.id, {
                type: "GITEA",
                message: "Failed to process Gitea webhook",
                status: "failed",
                error: err.message
            });
        }
        res.status(500).json({ error: "Failed to process Gitea webhook" });
    }
}

module.exports = { handleGitea };
