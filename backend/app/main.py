import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_v1_router
from app.core.config import settings

logger = logging.getLogger(__name__)

app = FastAPI(
    title="Coffee Chain API",
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(api_v1_router)


@app.get("/health")
async def health_check():
    return {"status": "ok"}


@app.on_event("startup")
async def start_scheduler():
    """Start APScheduler cron jobs for AI agent orchestration."""
    try:
        from apscheduler.schedulers.asyncio import AsyncIOScheduler
        from apscheduler.triggers.cron import CronTrigger

        from app.db.session import async_session_factory
        from app.services.agent_orchestrator import run_daily_churn_scan, run_daily_forecast

        scheduler = AsyncIOScheduler()

        async def _churn_scan_job():
            async with async_session_factory() as db:
                await run_daily_churn_scan(db)

        async def _forecast_job():
            async with async_session_factory() as db:
                await run_daily_forecast(db)

        # Daily churn scan + offer generation at 07:00
        scheduler.add_job(
            _churn_scan_job,
            CronTrigger(hour=7, minute=0),
            id="daily_churn_scan",
            replace_existing=True,
        )

        # Daily demand forecast at 22:00
        scheduler.add_job(
            _forecast_job,
            CronTrigger(hour=22, minute=0),
            id="daily_demand_forecast",
            replace_existing=True,
        )

        scheduler.start()
        app.state.scheduler = scheduler
        logger.info("APScheduler started: churn_scan@07:00, demand_forecast@22:00")

    except ImportError:
        logger.warning("APScheduler not installed — cron jobs disabled. Add apscheduler>=3.10 to requirements.txt")
    except Exception:
        logger.exception("Failed to start APScheduler — cron jobs will not run")


@app.on_event("shutdown")
async def stop_scheduler():
    scheduler = getattr(app.state, "scheduler", None)
    if scheduler:
        scheduler.shutdown(wait=False)
        logger.info("APScheduler stopped")
