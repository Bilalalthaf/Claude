# WhatsApp → Claude Code Bridge

Send WhatsApp messages to control Claude like a coding assistant — run commands, edit files, create GitHub PRs, all from chat.

## Architecture

```
Your WhatsApp → Twilio → your server (server.js) → Claude API (with tools) → reply back
```

## Setup in 5 steps

### 1. Install dependencies

```bash
cd whatsapp-claude
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Fill in your values (see below)
```

Required values in `.env`:
| Variable | Where to get it |
|---|---|
| `TWILIO_ACCOUNT_SID` | console.twilio.com → Account Info |
| `TWILIO_AUTH_TOKEN` | console.twilio.com → Account Info |
| `TWILIO_WHATSAPP_FROM` | `whatsapp:+14155238886` (Twilio sandbox number) |
| `YOUR_WHATSAPP_NUMBER` | Your number with country code, e.g. `whatsapp:+447700123456` |
| `ANTHROPIC_API_KEY` | console.anthropic.com |
| `WORKSPACE_DIR` | Absolute path to your project folder |

Optional:
| Variable | Purpose |
|---|---|
| `GITHUB_TOKEN` | For GitHub API calls (create PRs, issues, etc.) |
| `GITHUB_REPO` | Default repo (`owner/repo`) |

### 3. Expose your server publicly (for Twilio webhook)

Use [ngrok](https://ngrok.com) for local dev:

```bash
ngrok http 3000
# Copy the https URL, e.g. https://abc123.ngrok.io
```

Or deploy to Railway / Render / Fly.io for a permanent URL.

### 4. Connect Twilio sandbox

1. Go to [console.twilio.com/try-twilio/whatsapp/sandbox](https://console.twilio.com/try-twilio/whatsapp/sandbox)
2. From your phone, send the join code to +1 415 523 8886 (shown on the page)
3. Set **"When a message comes in"** webhook to: `https://your-ngrok-url/webhook`
4. Method: `HTTP POST`

### 5. Start the server

```bash
npm start
```

## Usage examples (from WhatsApp)

```
You: show me what files are in the project
Claude: index.html, script.js, styles.css, package.json

You: create a new file called utils.js with a function that formats dates
Claude: Created utils.js with a formatDate(date) function using Intl.DateTimeFormat.

You: run git status
Claude: On branch main. Modified: utils.js, index.html

You: commit all changes with message "add date utils"
Claude: [main abc1234] add date utils — 2 files changed

You: create a GitHub PR titled "Add date utilities"
Claude: PR created: https://github.com/owner/repo/pull/42

You: /reset
Claude: Session cleared. Starting fresh.
```

## Deployment (permanent URL)

### Railway (recommended — free tier available)

```bash
npm install -g @railway/cli
railway login
railway init
railway up
```

Set environment variables in the Railway dashboard, then use the generated URL as your Twilio webhook.

### Fly.io

```bash
fly launch
fly secrets set ANTHROPIC_API_KEY=... TWILIO_ACCOUNT_SID=... # etc.
fly deploy
```
