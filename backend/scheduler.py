import logging
from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from config import settings

logger = logging.getLogger(__name__)
_scheduler = BackgroundScheduler(timezone="Asia/Karachi")


def _run_daily_report() -> None:
    # Import here to avoid circular imports at module load time
    from accounting import get_financial_snapshot
    from claude_client import generate_insight
    from whatsapp import send_report

    try:
        logger.info("Running daily financial report")
        snapshot = get_financial_snapshot()
        insight = generate_insight(snapshot)
        send_report(insight)
        logger.info("Daily report sent successfully")
    except Exception:
        logger.exception("Daily report failed")


def _run_weekly_report() -> None:
    from accounting import get_financial_snapshot
    from claude_client import generate_insight
    from whatsapp import send_report

    try:
        logger.info("Running weekly financial report")
        snapshot = get_financial_snapshot()
        user_question = (
            "Give me a detailed weekly business summary. "
            "Focus on week-over-week trends, top receivables, and cash position."
        )
        insight = generate_insight(snapshot, user_question=user_question)
        send_report(f"*Weekly Summary*\n\n{insight}")
        logger.info("Weekly report sent successfully")
    except Exception:
        logger.exception("Weekly report failed")


def start() -> None:
    _scheduler.add_job(
        _run_daily_report,
        CronTrigger(
            hour=settings.daily_report_hour,
            minute=settings.daily_report_minute,
        ),
        id="daily_report",
        replace_existing=True,
    )
    _scheduler.add_job(
        _run_weekly_report,
        CronTrigger(
            day_of_week=settings.weekly_report_day,
            hour=settings.daily_report_hour,
            minute=settings.daily_report_minute,
        ),
        id="weekly_report",
        replace_existing=True,
    )
    _scheduler.start()
    logger.info(
        "Scheduler started — daily at %02d:%02d, weekly on %s",
        settings.daily_report_hour,
        settings.daily_report_minute,
        settings.weekly_report_day,
    )


def stop() -> None:
    _scheduler.shutdown(wait=False)
