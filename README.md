# Coffee Chain Management Platform

A platform for a coffee chain with 10+ locations consisting of a customer mobile app, staff dashboard, backend API, and AI agents.

## Architecture

```
┌─────────────┐     ┌─────────────┐
│  Mobile App │     │  Dashboard  │
│  (Expo)     │     │  (Next.js)  │
└──────┬──────┘     └──────┬──────┘
       │                   │
       └───────┬───────────┘
               │
        ┌──────▼──────┐
        │    Nginx     │
        │  (reverse    │
        │   proxy)     │
        └──────┬──────┘
               │
        ┌──────▼──────┐
        │   Backend   │
        │  (FastAPI)  │
        └──┬───────┬──┘
           │       │
    ┌──────▼──┐ ┌──▼──────┐
    │ Postgres│ │  Redis  │
    └─────────┘ └─────────┘
```

## Prerequisites

- Docker & Docker Compose
- Node.js 22+ (for mobile development)
- Python 3.12+ (for local backend development)

## Quick Start

```bash
# 1. Configure environment
cp .env.example .env
# Edit .env with your values

# 2. Start all services
docker compose up -d

# 3. Run database migrations
docker compose exec backend alembic upgrade head

# 4. Access
# Dashboard: http://localhost
# API docs:  http://localhost:8000/docs
# API:       http://localhost/api/v1/
```

## Project Structure

- `backend/` — FastAPI Python API + AI agents
- `dashboard/` — Next.js staff/owner dashboard
- `mobile/` — Expo React Native customer app
- `infrastructure/` — Docker, nginx configs

## AI Agent Architecture

The platform runs 4 specialized AI agents coordinated by `AgentOrchestrator`. Agents communicate exclusively through shared PostgreSQL tables — they never call each other directly.

```
ORDER COMPLETED (trigger)
        │
        ▼
CustomerIntelligenceAgent ──writes──► customer_profiles table
        │                                      │
        │ (cron 07:00)                         ▼ (read by)
        ▼                              ChatbotAgent (personalized replies)
  churn scan ──LLM──► sent_offers ──► push notification

CRON 22:00
        │
        ▼
DemandForecastAgent ──writes──► demand_forecasts table
                                        │
                             ┌──────────┴──────────┐
                             ▼                     ▼
                      ScheduleAgent         Dashboard /inventar
                   (data-driven peaks)      Dashboard /preturi
```

### Agent 1 — ChatbotAgent

**File:** `backend/app/agents/chatbot_agent.py`  
**Trigger:** `POST /api/v1/chat/` (every user message)  
**Model:** gpt-4o-mini (~2 400 tokens/turn)

Conversational assistant ("Barista AI") that helps customers explore the menu, get personalized recommendations, and place orders via natural language in Romanian. Uses LangChain tool-calling in a loop (max 5 iterations per message), with 1-hour in-memory conversation history per user.

**Tools available to the LLM:**

| Tool | What it does |
|------|-------------|
| `get_menu(category?)` | Lists available products filtered by category |
| `get_order_history()` | Fetches the customer's last 10 orders |
| `get_locations()` | Lists all active coffee shop locations |
| `suggest_nearest_location(lat, lng)` | Haversine distance to find the closest location |
| `place_order(location_id, items_json)` | Creates an order in the database |
| `get_customer_profile()` | Reads behavioral profile from `customer_profiles` table |

The `get_customer_profile` tool enables personalized replies: "Your usual Cappuccino?" or "Based on your history, you order mostly in the mornings."

---

### Agent 2 — CustomerIntelligenceAgent

**File:** `backend/app/agents/customer_intelligence.py`  
**Triggers:** (a) async after every completed order; (b) daily cron at 07:00  
**Model:** gpt-4o-mini only for offer text generation (~580 tokens/offer); everything else is deterministic

Three pipelines running in sequence:

**Pipeline 1 — Profile computation (deterministic, 0 tokens)**  
Aggregates order history in Python to compute: favorite products (by quantity ordered), favorite category, preferred hour range, preferred days of week, average order value, visit frequency in days, total spent. Results are upserted into `customer_profiles` immediately after each completed order.

**Pipeline 2 — Churn risk scoring (deterministic rule, 0 tokens)**  
Compares days since last order against the customer's normal inter-order interval. Risk formula: if `days_since_last > 1.5 × visit_frequency_days`, the customer is at risk. Score is a float 0.0–1.0 stored in `customer_profiles.churn_risk_score`. Customers who ordered in the last 7 days always score 0.0.

**Pipeline 3 — Offer generation (LLM, ~580 tokens/offer)**  
Daily at 07:00, scans all customers with `churn_risk_score > 0.3`. For each at-risk customer, calls gpt-4o-mini once to generate a personalized Romanian push notification message referencing their favorite product and a discount. Checks `sent_offers` table to avoid sending more than one offer per customer per week. Sends via Expo Push API. Falls back to a deterministic template if no API key is configured.

**Segment label examples:** `Cappuccino devotee, dimineți, luni–vineri` · `Latte lover, la prânz, weekend`

---

### Agent 3 — DemandForecastAgent

**File:** `backend/app/agents/demand_forecast_agent.py`  
**Trigger:** Daily cron at 22:00; manual via `POST /api/v1/forecasts/refresh`  
**Model:** None — 100% deterministic, 0 tokens, 0 API cost

Forecasts order demand per location, per hour of day, for the next 7 days. Uses the last 30 days of completed orders as the historical baseline.

**Algorithm:**
1. For each active location, fetch all completed orders from the past 30 days.
2. Group orders by `(day_of_week, hour_of_day)` and compute the average quantity per occurrence of that slot across weeks.
3. Upsert one `demand_forecasts` row per `(location, date, hour)` for the next 7 days.
4. Confidence score scales with the number of historical data points (capped at 1.0 after 10+ observations).

**Derived outputs (also deterministic):**

- **Demand heatmap** — `GET /api/v1/forecasts/demand?location_id=&date=` returns `{hour: predicted_quantity}` used by the dashboard `/inventar` page and by ScheduleAgent.
- **Peak hours** — hours above the 70th percentile of average demand are classified as peaks and passed to ScheduleAgent.
- **Happy Hour suggestions** — `GET /api/v1/forecasts/happy-hour` finds consecutive low-demand windows (below 60% of daily average) and recommends a 15% discount. Shown in dashboard `/preturi`.

---

### Agent 4 — ScheduleAgent

**File:** `backend/app/agents/schedule_agent.py` + `backend/app/services/schedule_service.py`  
**Trigger:** `POST /api/v1/schedules/generate` (owner-initiated or Thursday cron)  
**Model:** gpt-4o-mini as optional fallback only (~3 500 tokens); default path is fully deterministic

Generates weekly staff schedules per location. **Deterministic-first**: the LLM is only invoked when the deterministic algorithm produces zero shifts (e.g., extreme constraint combinations).

**Deterministic algorithm (always runs first):**
- Loads staff availability windows from `staff_availability` table.
- Intersects each availability window with the location's `opening_hours`.
- Caps individual shifts at 8 hours and enforces 40 h/week maximum.
- Enforces 8-hour minimum rest between consecutive days.
- Assigns shifts using a least-hours-first sort (fair distribution).
- Uses cross-location staff only when no primary staff cover a day.
- Reads demand heatmap from `demand_forecasts` to inform peak-hour awareness (data-driven, not hardcoded).

**LLM fallback (only when deterministic returns 0 shifts):**  
Sends a structured prompt with staff availability, opening hours, and hard/soft constraints. Parses the JSON response and validates it server-side before persisting.

---

### Cost Summary

| Agent | Approach | Est. monthly cost |
|-------|----------|-------------------|
| ChatbotAgent | LLM gpt-4o-mini | ~$2.70 |
| CustomerIntelligence — profiling + churn | Deterministic SQL | $0.00 |
| CustomerIntelligence — offer messages | LLM gpt-4o-mini | ~$0.15 |
| ScheduleAgent | Deterministic primary, LLM fallback | ~$0.01 |
| DemandForecastAgent | Fully deterministic | $0.00 |
| **Total** | | **~$2.86/month** |

Equivalent functionality with all 6 original planned agents using LLM calls would cost ~$15–25/month. **Savings: ~85%.**

### New API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v1/forecasts/demand` | Staff | Demand heatmap for a location + date |
| GET | `/api/v1/forecasts/happy-hour` | Owner | Low-demand slots suitable for promotions |
| POST | `/api/v1/forecasts/refresh` | Owner | Manually trigger forecast refresh |
| POST | `/api/v1/promotions/` | Owner | Create a promotion rule |
| GET | `/api/v1/promotions/` | Staff | List promotion rules |
| PUT | `/api/v1/promotions/{id}` | Owner | Update / activate / deactivate promotion |
| DELETE | `/api/v1/promotions/{id}` | Owner | Delete promotion rule |

### New Database Tables

| Table | Purpose |
|-------|---------|
| `customer_profiles` | Behavioral profile per customer (favorites, frequency, churn score, segment label) |
| `sent_offers` | Offer history — prevents re-sending within 7 days, tracks redemption |
| `demand_forecasts` | Hourly demand predictions per location for the next 7 days |
| `promotion_rules` | Owner-controlled promotions; `auto_suggested=true` marks AI-generated suggestions |
