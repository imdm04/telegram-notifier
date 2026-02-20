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
                const msg = error.message || "";

                // Filter out common "errors" that are just cancellations or timeouts from restart logic
                if (msg.includes("aborted")) return;

                console.error(`[Bot: ${botData.name}] Polling Error: ${error.code} - ${msg}`);

                // Check for fatal connection errors
                const isFatal = ['EFATAL', 'ETIMEDOUT', 'ECONNRESET'].includes(error.code) || msg.includes("AggregateError");

                if (isFatal) {
                    // Prevent piling up reconnect attempts
                    if (bot._isReconnecting) return;
                    bot._isReconnecting = true;

                    console.log(`[Bot: ${botData.name}] Connection lost. Reconnecting in 10s...`);

                    setTimeout(() => {
                        try {
                            // Try to stop gracefully, then restart
                            bot.stopPolling({ cancel: true }).then(() => {
                                console.log(`[Bot: ${botData.name}] Polling stopped. Restarting...`);
                                return bot.startPolling();
                            }).catch((err) => {
                                console.warn(`[Bot: ${botData.name}] Stop polling failed (expected): ${err.message}`);
                                // Even if stop failed, try to start
                                return bot.startPolling();
                            }).then(() => {
                                console.log(`[Bot: ${botData.name}] Reconnected.`);
                            }).catch((err) => {
                                console.error(`[Bot: ${botData.name}] Restart failed: ${err.message}`);
                            }).finally(() => {
                                bot._isReconnecting = false;
                            });
                        } catch (e) {
                            console.error(`[Bot: ${botData.name}] Reconnect failed: ${e.message}`);
                            bot._isReconnecting = false;
                        }
                    }, 10000);
                }
            });

            bot.on("error", (error) => {
                console.error(`[Bot: ${botData.name}] General Error: ${error.message}`);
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
