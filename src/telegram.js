const TelegramBot = require("node-telegram-bot-api");
const { getBots, addChat } = require("./db");

class BotManager {
    constructor() {
        this.instances = new Map(); // Map<botId, TelegramBot>
    }

    initialize() {
        const bots = getBots();
        console.log(`Initializing ${bots.length} bots...`);

        // Stop existing instances if any (simplistic reload approach)
        this.instances.forEach(bot => {
            try { bot.stopPolling(); } catch (e) { }
        });
        this.instances.clear();

        bots.forEach(botData => {
            this.startBot(botData);
        });
    }

    startBot(botData) {
        if (!botData.token) return;

        try {
            const bot = new TelegramBot(botData.token, { polling: true });

            bot.on("message", (msg) => {
                const chatId = msg.chat.id;
                const type = msg.chat.type;
                const title = msg.chat.title || msg.chat.username || msg.from.first_name;

                console.log(`[Bot: ${botData.name}] Received message from ${title} (${chatId})`);

                // Save detected chat ID to DB, associated with this Bot ID
                addChat(chatId, title, type, botData.id);
            });

            bot.on("polling_error", (error) => {
                // Log but don't crash
                console.error(`[Bot: ${botData.name}] Polling Error: ${error.code}`);
            });

            this.instances.set(botData.id, bot);
            console.log(`Started bot: ${botData.name}`);
        } catch (error) {
            console.error(`Failed to start bot ${botData.name}:`, error.message);
        }
    }

    removeBot(botId) {
        const bot = this.instances.get(botId);
        if (bot) {
            bot.stopPolling();
            this.instances.delete(botId);
        }
    }

    async sendMessage(botId, chatIds, message) {
        const bot = this.instances.get(botId);
        if (!bot) {
            console.error(`Bot instance not found for ID: ${botId}`);
            return; // Fail gracefully
        }

        if (!Array.isArray(chatIds)) {
            chatIds = [chatIds];
        }

        const promises = chatIds.map((id) =>
            bot.sendMessage(id, message, { parse_mode: "Markdown" }).catch((err) => {
                console.error(`Failed to send message to ${id} via bot ${botId}:`, err.message);
            })
        );

        await Promise.all(promises);
    }

    // Add a new bot dynamically without restart
    addBotInstance(botData) {
        this.startBot(botData);
    }
}

const botManager = new BotManager();

module.exports = { botManager };
