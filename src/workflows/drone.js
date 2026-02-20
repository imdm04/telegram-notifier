const axios = require("axios");
const { botManager } = require("../telegram");
const { logNotification } = require("../logger");

const DRONE_SERVER = process.env.DRONE_SERVER;
const DRONE_TOKEN = process.env.DRONE_TOKEN;

async function getFailureLogs(repo, buildNumber) {
    try {
        const url = `${DRONE_SERVER}/api/repos/${repo}/builds/${buildNumber}/logs`;

        const res = await axios.get(url, {
            headers: { Authorization: `Bearer ${DRONE_TOKEN}` }
        });

        // Collect last 20 log lines
        const lines = [];

        res.data.forEach(step => {
            if (step.logs) {
                const stepLines = step.logs.split("\n").slice(-20);
                lines.push(`🔹 ${step.name}\n${stepLines.join("\n")}`);
            }
        });

        return lines.join("\n\n").slice(0, 3500); // Telegram limit safety
    } catch (err) {
        console.error("Failed to fetch Drone logs:", err.message);
        return "⚠ Unable to fetch failure logs.";
    }
}

async function handleDrone(req, res) {
    try {
        const build = req.body;
        const chatIds = req.project ? req.project.chatIds : [];
        const botId = req.project ? req.project.botId : null;

        const repo = build.repository?.slug || build.repo?.name;
        const buildNumber = build.build?.number;
        const status = build.build?.status;

        if (chatIds.length === 0 || !botId) {
            console.warn("No chat IDs or Bot ID found for this project.");
            return res.status(400).json({ error: "Configuration missing" });
        }

        let message =
            `🚀 *Drone Build ${status.toUpperCase()}*\n\n` +
            `*Repo:* ${repo}\n` +
            `*Branch:* ${build.build?.branch}\n` +
            `*Commit:* ${build.commit?.sha?.slice(0, 7)}\n` +
            `*Author:* ${build.commit?.author}\n` +
            `🔗 ${build.build?.link}`;

        // If failed → attach logs
        if (status === "failure") {
            const logs = await getFailureLogs(repo, buildNumber);

            message += `\n\n❌ *Failure Logs (last lines):*\n\`\`\`\n${logs}\n\`\`\``;
        }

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
