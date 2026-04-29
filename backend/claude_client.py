import json
import anthropic
from config import settings

_client = anthropic.Anthropic(api_key=settings.anthropic_api_key)
_MODEL = "claude-sonnet-4-6"

_SYSTEM_PROMPT = """You are a sharp financial analyst assistant for a business using Busy accounting software.
You receive structured financial data from their SQL Server database and answer questions or produce summaries.

Rules:
- Be concise — this is a WhatsApp message, so keep responses under 400 words.
- Use plain text (no markdown headers or bullet symbols that look odd in WhatsApp).
  Use line breaks and simple dashes for lists.
- State numbers clearly with currency (assume PKR unless told otherwise).
- Flag anything that needs attention (overdue receivables, high expenses, low cash).
- If asked something the data doesn't cover, say so honestly.
- For scheduled reports, open with a one-line headline, then key numbers, then 1-2 action points."""


def generate_insight(snapshot: dict, user_question: str | None = None) -> str:
    """
    Generate a WhatsApp-ready insight from a financial snapshot.
    Pass user_question=None for a scheduled summary report.
    """
    data_block = json.dumps(snapshot, indent=2, default=str)

    if user_question:
        user_content = (
            f"Financial data:\n{data_block}\n\n"
            f"Question: {user_question}"
        )
    else:
        user_content = (
            f"Financial data:\n{data_block}\n\n"
            "Produce a concise daily financial summary suitable for WhatsApp. "
            "Highlight the most important numbers and flag any issues."
        )

    response = _client.messages.create(
        model=_MODEL,
        max_tokens=600,
        system=[
            {
                "type": "text",
                "text": _SYSTEM_PROMPT,
                "cache_control": {"type": "ephemeral"},  # cache system prompt
            }
        ],
        messages=[{"role": "user", "content": user_content}],
    )

    return response.content[0].text
