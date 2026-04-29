"""
Handles incoming WhatsApp messages and routes them to Claude with live DB data.
"""

import logging
from accounting import get_financial_snapshot
from claude_client import generate_insight
from whatsapp import send_message, mark_as_read

logger = logging.getLogger(__name__)

# Only respond to messages from these phone numbers (E.164).
# Leave empty to allow anyone — tighten before going to production.
ALLOWED_SENDERS: set[str] = set()


def handle_incoming(payload: dict) -> None:
    """Process a single incoming WhatsApp webhook payload."""
    try:
        for entry in payload.get("entry", []):
            for change in entry.get("changes", []):
                value = change.get("value", {})
                messages = value.get("messages", [])
                for msg in messages:
                    _process_message(msg)
    except Exception:
        logger.exception("Error handling incoming WhatsApp payload")


def _process_message(msg: dict) -> None:
    if msg.get("type") != "text":
        return  # ignore media, reactions, etc.

    sender = msg["from"]           # E.164, e.g. "923001234567"
    message_id = msg["id"]
    text = msg["text"]["body"].strip()

    if ALLOWED_SENDERS and sender not in ALLOWED_SENDERS:
        logger.warning("Ignoring message from unlisted sender %s", sender)
        return

    mark_as_read(message_id)
    logger.info("Received from %s: %s", sender, text)

    snapshot = get_financial_snapshot()
    reply = generate_insight(snapshot, user_question=text)

    # WhatsApp `to` field needs the number with country code, no +
    send_message(f"+{sender}", reply)
    logger.info("Replied to %s", sender)
