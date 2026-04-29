import httpx
from config import settings

_API_URL = (
    f"https://graph.facebook.com/v19.0"
    f"/{settings.whatsapp_phone_number_id}/messages"
)
_HEADERS = {
    "Authorization": f"Bearer {settings.whatsapp_access_token}",
    "Content-Type": "application/json",
}


def send_message(to: str, text: str) -> dict:
    """Send a plain-text WhatsApp message. `to` must be E.164 format e.g. +923001234567"""
    payload = {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": to,
        "type": "text",
        "text": {"body": text},
    }
    with httpx.Client(timeout=15) as client:
        resp = client.post(_API_URL, headers=_HEADERS, json=payload)
        resp.raise_for_status()
        return resp.json()


def send_report(text: str) -> dict:
    """Send a scheduled report to the configured recipient."""
    return send_message(settings.whatsapp_recipient_phone, text)


def mark_as_read(message_id: str) -> None:
    """Mark an incoming message as read (shows double blue tick)."""
    payload = {
        "messaging_product": "whatsapp",
        "status": "read",
        "message_id": message_id,
    }
    with httpx.Client(timeout=10) as client:
        client.post(_API_URL, headers=_HEADERS, json=payload)
