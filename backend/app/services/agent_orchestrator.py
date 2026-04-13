"""AgentOrchestrator — the single coordination point for all AI agents.

Rules:
- Agents do NOT call each other directly.
- All inter-agent communication happens through shared DB tables.
- This module is the only place that sequences agent invocations.

Exported functions (called from order hooks and cron jobs):
- on_order_completed(db, order_id, user_id)  — triggered after every completed order
- run_daily_churn_scan(db)                   — cron 07:00 daily
- run_daily_forecast(db)                     — cron 22:00 daily
"""

import logging
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


async def on_order_completed(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Update the customer profile after an order is completed (Faza 1).

    Called synchronously from OrderService.update_status so the profile is
    fresh the next time the chatbot or a dashboard query reads it.
    """
    try:
        from app.agents.customer_intelligence import CustomerIntelligenceAgent
        agent = CustomerIntelligenceAgent()
        await agent.compute_profile(db, user_id)
    except Exception:
        # Non-critical — never let a profile update break the order flow
        logger.exception("AgentOrchestrator: on_order_completed failed for user %s", user_id)


async def run_daily_churn_scan(db: AsyncSession) -> None:
    """Daily 07:00 cron: score churn risk and send personalized LLM offers."""
    logger.info("AgentOrchestrator: starting daily churn scan")
    try:
        from app.agents.customer_intelligence import CustomerIntelligenceAgent
        agent = CustomerIntelligenceAgent()
        sent = await agent.scan_churn_and_generate_offers(db)
        logger.info("AgentOrchestrator: churn scan complete, sent %d offers", sent)
    except Exception:
        logger.exception("AgentOrchestrator: daily churn scan failed")


async def run_daily_forecast(db: AsyncSession) -> None:
    """Daily 22:00 cron: refresh demand forecasts for all locations (Faza 2)."""
    logger.info("AgentOrchestrator: starting daily demand forecast")
    try:
        from app.agents.demand_forecast_agent import DemandForecastAgent
        agent = DemandForecastAgent()
        await agent.run_forecast(db)
    except Exception:
        logger.exception("AgentOrchestrator: daily demand forecast failed")
