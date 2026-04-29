import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Query, Request, BackgroundTasks
from fastapi.responses import PlainTextResponse

import scheduler
from bot import handle_incoming
from config import settings

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s — %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler.start()
    yield
    scheduler.stop()


app = FastAPI(title="Busy Accounting → Claude → WhatsApp", lifespan=lifespan)


# ---------------------------------------------------------------------------
# Meta webhook verification (one-time setup)
# ---------------------------------------------------------------------------

@app.get("/webhook")
def verify_webhook(
    hub_mode: str = Query(alias="hub.mode", default=""),
    hub_verify_token: str = Query(alias="hub.verify_token", default=""),
    hub_challenge: str = Query(alias="hub.challenge", default=""),
):
    if hub_mode == "subscribe" and hub_verify_token == settings.whatsapp_verify_token:
        logger.info("Webhook verified by Meta")
        return PlainTextResponse(hub_challenge)
    raise HTTPException(status_code=403, detail="Verification failed")


# ---------------------------------------------------------------------------
# Incoming WhatsApp messages
# ---------------------------------------------------------------------------

@app.post("/webhook")
async def receive_webhook(request: Request, background_tasks: BackgroundTasks):
    payload = await request.json()
    # Process in background so we return 200 immediately (Meta requires fast ack)
    background_tasks.add_task(handle_incoming, payload)
    return {"status": "ok"}


# ---------------------------------------------------------------------------
# Manual triggers (useful for testing without waiting for the scheduler)
# ---------------------------------------------------------------------------

@app.post("/trigger/daily")
def trigger_daily():
    """Manually fire the daily report right now."""
    from accounting import get_financial_snapshot
    from claude_client import generate_insight
    from whatsapp import send_report

    snapshot = get_financial_snapshot()
    insight = generate_insight(snapshot)
    send_report(insight)
    return {"status": "sent", "preview": insight[:200]}


@app.post("/trigger/weekly")
def trigger_weekly():
    """Manually fire the weekly report right now."""
    from accounting import get_financial_snapshot
    from claude_client import generate_insight
    from whatsapp import send_report

    snapshot = get_financial_snapshot()
    insight = generate_insight(
        snapshot,
        user_question=(
            "Give me a detailed weekly business summary. "
            "Focus on week-over-week trends, top receivables, and cash position."
        ),
    )
    send_report(f"Weekly Summary\n\n{insight}")
    return {"status": "sent", "preview": insight[:200]}


@app.get("/health")
def health():
    return {"status": "ok"}
