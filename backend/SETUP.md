# Busy Accounting → Claude → WhatsApp — Setup Guide

## Prerequisites

- Python 3.11+
- ODBC Driver 17 for SQL Server installed on the server machine
- Busy accounting SQL Server accessible (local or network)
- Meta Developer account with WhatsApp Business Cloud app approved

---

## 1. Install ODBC Driver (if not already installed)

**Windows:**
Download from Microsoft: "ODBC Driver 17 for SQL Server"

**Ubuntu/Debian:**
```bash
curl https://packages.microsoft.com/keys/microsoft.asc | apt-key add -
curl https://packages.microsoft.com/config/ubuntu/22.04/prod.list > /etc/apt/sources.list.d/mssql-release.list
apt-get update && ACCEPT_EULA=Y apt-get install msodbcsql17
```

---

## 2. Python environment

```bash
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

---

## 3. Environment variables

```bash
cp .env.example .env
# Edit .env with your actual values
```

Key values to fill in:
- `SQL_SERVER_DATABASE` — the Busy company database name (visible in SSMS)
- `ANTHROPIC_API_KEY` — from console.anthropic.com
- `WHATSAPP_PHONE_NUMBER_ID` — Meta Developer Console → App → WhatsApp → API Setup
- `WHATSAPP_ACCESS_TOKEN` — create a permanent System User token in Meta Business Manager
- `WHATSAPP_VERIFY_TOKEN` — any secret string you choose (you'll enter this in Meta Console too)
- `WHATSAPP_RECIPIENT_PHONE` — your WhatsApp number in E.164 format e.g. `+923001234567`

---

## 4. Adapt SQL queries to your Busy schema

Open `accounting.py`. Run these in SSMS to confirm your table/column names:

```sql
SELECT TOP 1 * FROM trn_main
SELECT TOP 1 * FROM trn_accounting
SELECT TOP 1 * FROM mst_account
SELECT TOP 1 * FROM mst_party
```

Busy versions differ slightly. Common differences:
- `VoucherType` values: may be 'Sales Invoice' vs 'Sales' — check with `SELECT DISTINCT VoucherType FROM trn_main`
- `PendingAmount` column: may be named `BalanceAmount` or `OutstandingAmount`
- `ClosingBalance` in `mst_account`: may be `Balance` or `CurrentBalance`

---

## 5. Run the server

```bash
uvicorn main:app --host 0.0.0.0 --port 8000
```

For production use a process manager (systemd, PM2, or Docker).

---

## 6. Expose to the internet (Meta needs a public HTTPS URL)

Options:
- **ngrok** (quickest for testing): `ngrok http 8000` → copies HTTPS URL
- **Cloudflare Tunnel** (free, stable): `cloudflared tunnel --url http://localhost:8000`
- Deploy to a VPS and point a domain to it

---

## 7. Register the webhook in Meta Developer Console

1. Go to your App → WhatsApp → Configuration
2. Webhook URL: `https://your-domain.com/webhook`
3. Verify Token: same value as `WHATSAPP_VERIFY_TOKEN` in your `.env`
4. Subscribe to the `messages` field

---

## 8. Test

```bash
# Test DB connection
python -c "from accounting import get_financial_snapshot; import json; print(json.dumps(get_financial_snapshot(), indent=2))"

# Manually trigger a WhatsApp report (server must be running)
curl -X POST http://localhost:8000/trigger/daily
```

Then send a WhatsApp message to your business number and you should get a reply.

---

## Scheduled reports

Default: daily at 08:00 and weekly on Monday at 08:00 (Asia/Karachi timezone).
Change via `DAILY_REPORT_HOUR`, `DAILY_REPORT_MINUTE`, `WEEKLY_REPORT_DAY` in `.env`.

---

## Restricting who can chat with the bot

Edit `ALLOWED_SENDERS` in `bot.py`:

```python
ALLOWED_SENDERS = {"923001234567", "923009876543"}  # numbers without +
```

Leave the set empty to allow any sender.
