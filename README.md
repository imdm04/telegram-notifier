# Telegram Bot Notifier

A self-hosted Telegram notification system with a modern dashboard, multi-bot support, and webhook integrations for Gitea, Drone CI, and custom events.

## Features
- **Modern Dashboard**: Manage bots, projects, and chats in a clean UI.
- **Multi-Bot Support**: Connect multiple Telegram bots to different projects.
- **Webhook Integrations**: Built-in support for Gitea and Drone CI webhooks.
- **Secure**:
    - **First-Run Setup**: Set your own admin password on first launch.
    - **Authentication**: JWT-based session management.
    - **Password Hashing**: Bcrypt encryption for stored credentials.
- **Logging**: Per-project notification logs.

## Installation

1.  **Clone the repository:**
    ```bash
    git clone https://github.com/yourusername/telegram-notifier.git
    cd telegram-notifier
    ```

2.  **Install dependencies:**
    ```bash
    npm install
    ```

3.  **Start the server:**
    ```bash
    npm start
    ```

4.  **First-Run Setup:**
    -   Open browser to `http://localhost:4000`.
    -   You will be redirected to a **Setup Page**.
    -   Create an admin password and set your Base URL (for webhook generation).

## Usage

### Adding a Bot
1.  Create a bot via `@BotFather` on Telegram.
2.  Copy the **API Token**.
3.  In the Dashboard, go to **Bots** -> **Add Bot**.
4.  Paste the token and give it a name.

### Adding a Project
1.  Go to **Dashboard** -> **New Project**.
2.  Select a Bot.
3.  Select the Chats you want to notify (chats appear after you send a message to the bot).
4.  Use the generated **Webhook URLs** in your external services (Gitea, Drone, etc.).

## Resetting Password
If you forget your admin password, you can reset it via the CLI:

```bash
node src/scripts/reset-auth.js <new_password>
```

## Environment Variables
Create a `.env` file to configure advanced settings:

| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | Port to run the server on | `4000` |
| `JWT_SECRET` | Secret key for JWT tokens | `fallback...` |
| `BASE_URL` | Base URL for webhook generation | `http://localhost:<PORT>` |

## License
MIT
