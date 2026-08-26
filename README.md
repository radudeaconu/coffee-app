# Coffee Chain — AI-Powered Management Platform

**English** · [Română](README.ro.md)

> Distributed system for a coffee shop chain (10+ locations): a customer mobile app,
> a staff and owner dashboard, a backend API, and AI agents for customer retention
> and operations. This document describes the architecture, technology stack, design
> decisions, and how the AI agents work. It serves as the basis for the author's
> bachelor's thesis.

---

## Table of Contents

1. [Summary](#1-summary)
2. [Context and Motivation](#2-context-and-motivation)
3. [System Architecture](#3-system-architecture)
4. [Technology Stack](#4-technology-stack)
5. [Data Model](#5-data-model)
6. [AI Agents](#6-ai-agents)
7. [Authentication and Security](#7-authentication-and-security)
8. [Card Payments (Stripe)](#8-card-payments-stripe)
9. [Loyalty and Rewards System](#9-loyalty-and-rewards-system)
10. [Push Notifications](#10-push-notifications)
11. [CI/CD and Deployment](#11-cicd-and-deployment)
12. [Testing](#12-testing)
13. [Demo Seed and Presentation](#13-demo-seed-and-presentation)
14. [Design Decisions and Trade-offs](#14-design-decisions-and-trade-offs)
15. [Known Limitations and Future Work](#15-known-limitations-and-future-work)
16. [Appendices](#16-appendices)

---

## 1. Summary

The platform combines three client applications (mobile + dashboard) with a single
Python backend that exposes a REST API and orchestrates **4 specialized AI agents**.
The agents communicate with each other exclusively through PostgreSQL tables — no
agent calls another directly, which allows independent scaling and simplified
debugging.

**Key figures:**

- **Backend**: 175+ automated tests (pytest + SQLite), 13 REST routers, 11 SQLAlchemy
  models, 11 Alembic migrations.
- **Mobile**: Expo SDK 54, ~25 screens, file-based routing via expo-router v6.
- **Dashboard**: Next.js 14 App Router, 12 pages, full control for staff/owner.
- **Infrastructure**: Docker Compose + Nginx + Let's Encrypt + self-hosted GitHub
  Actions runner, automatic deployment on every push to `main`.
- **AI**: 4 working agents, estimated monthly cost ~$2.86 (vs. ~$15–25 if they were
  all LLM-based), a ~85% saving from combining deterministic logic with LLM calls.

---

## 2. Context and Motivation

"Grab and go" coffee chains (e.g. 5 to go, Ted's) operate on thin per-product
margins, so operational optimization (stock, staffing, pricing) and customer
retention matter enormously. Commercial solutions (Square, Toast, Lightspeed) are
expensive, carry features irrelevant to a local business model, and leave no room
for AI customization.

**The problem**:

1. High-loyalty customers need personalized offers at contextually relevant moments.
2. Inventory and work schedules are computed by rule of thumb, leading to stockouts
   or overstaffing.
3. Card payment through a classic POS does not allow a smooth pickup-ordering flow.

**The solution**: an open single-tenant platform where the chain manager has full
control and AI assists with operational and marketing decisions.

---

## 3. System Architecture

### 3.1 High-Level Diagram

```
┌──────────────────────┐         ┌─────────────────────────┐
│  Mobile App (Expo)   │         │  Dashboard (Next.js)    │
│  Customer-facing     │         │  Staff + Owner          │
│  - Browse, Cart      │         │  - Orders queue         │
│  - AI Chatbot        │         │  - Menu / inventory     │
│  - Inline payment    │         │  - Schedules, pricing   │
└──────────┬───────────┘         └────────────┬────────────┘
           │ HTTPS                            │ HTTPS
           └─────────────┬────────────────────┘
                         │
                  ┌──────▼──────┐
                  │   Nginx     │  reverse proxy, SSL termination,
                  │  (Docker)   │  Stripe webhook rate limiting
                  └──────┬──────┘
                         │
                  ┌──────▼─────────┐
                  │  FastAPI       │  JWT auth, REST /api/v1
                  │  Backend       │  + APScheduler (cron)
                  └──┬──────┬──────┘
                     │      │
                     ▼      ▼
              ┌──────────┐ ┌────────┐
              │PostgreSQL│ │ Redis  │   (Redis is installed but
              │   16     │ │   7    │    not actively used yet
              └──────────┘ └────────┘    — see §15)

   External services:
   ┌─────────────┐  ┌──────────────┐  ┌─────────────┐
   │ Stripe      │  │ OpenAI       │  │ Expo Push   │
   │ PaymentInt. │  │ gpt-4o-mini  │  │ FCM/APNs    │
   └─────────────┘  └──────────────┘  └─────────────┘
```

### 3.2 Design Principles

- **Stateless backend**: any backend container is interchangeable. All sessions are
  JWT (HS256); there is no server-side session store.
- **Async end-to-end**: SQLAlchemy 2.0 + asyncpg + FastAPI async — a single worker
  can serve hundreds of concurrent requests for I/O-bound work.
- **Agent communication through the DB, not RPC**: the AI agents never call each
  other, they only write to and read from dedicated tables. This means an agent can
  be run, stopped, or replaced without affecting the others. The execution trace
  stays in the relational schema, easy to inspect.
- **Deterministic before LLM**: wherever a classic algorithm can produce the result,
  it runs first. The LLM steps in only for natural language or edge cases.

### 3.3 Monorepo Structure

```
coffee-app/
├── backend/                      FastAPI + Python 3.12
│   ├── app/
│   │   ├── agents/               4 AI agents
│   │   ├── api/v1/               13 REST routers
│   │   ├── core/                 config + security
│   │   ├── db/                   async session, SQLAlchemy base
│   │   ├── models/               11 SQLAlchemy models
│   │   ├── schemas/              Pydantic v2
│   │   ├── services/             business logic
│   │   └── scripts/              seed, seed_demo
│   ├── alembic/                  11 migrations
│   └── tests/                    pytest + aiosqlite
├── mobile/                       Expo SDK 54
│   ├── app/                      screens (file-based routing)
│   ├── components/               reusable UI
│   └── lib/                      contexts, hooks, API client
├── dashboard/                    Next.js 14 App Router
│   ├── app/
│   ├── components/
│   └── lib/
├── infrastructure/
│   ├── nginx/                    nginx.prod.conf
│   └── certbot/                  init-letsencrypt.sh
├── docker-compose.yml            local dev
├── docker-compose.prod.yml       production
└── .github/workflows/            test.yml + deploy.yml
```

---

## 4. Technology Stack

### 4.1 Backend (Python 3.12)

| Component | Technology | Rationale |
|---|---|---|
| Web framework | **FastAPI** 0.115+ | Automatic OpenAPI, dependency injection, native async |
| ORM | **SQLAlchemy 2.0** (Mapped[] / async) | Static typing, async-first |
| DB driver | **asyncpg** | Fastest PostgreSQL driver for Python |
| Migrations | **Alembic** | De facto standard; raw SQL support for exotic cases |
| Validation | **Pydantic v2** + pydantic-settings | Runtime validation + env var parsing |
| Authentication | **python-jose** (JWT HS256) + **passlib[bcrypt]** | bcrypt cost 12; bcrypt==4.0.1 pinned (incompatible with passlib on newer versions) |
| Scheduler | **APScheduler** (AsyncIOScheduler) | In-process cron for run_daily_churn_scan (07:00) and run_daily_forecast (22:00) |
| AI orchestration | **LangChain 0.3** + **langchain-openai** | Tool-calling agent for the chatbot, without over-engineering |
| LLM | **OpenAI gpt-4o-mini** | Cost-effective ($0.15/1M input tokens) |
| Payments | **Stripe SDK 9.x** | PaymentIntent + webhook |
| Internal HTTP | **httpx** | Async, used in tests and for Expo Push |
| Logging | standard logging + structlog (planned) | — |

**Architectural pattern**: classic layering.

```
Router (FastAPI) → Service (business logic) → Model (SQLAlchemy)
                         ↓
                    Schema (Pydantic) for I/O
```

Routers never touch models directly — all logic goes through services. This keeps
testing clean: services can be exercised in isolation.

### 4.2 Mobile (TypeScript / React Native)

| Component | Technology | Version |
|---|---|---|
| Framework | **Expo** managed workflow | SDK 54 |
| Language | **TypeScript** | 5.7 |
| UI | **React Native** | 0.81 |
| React | — | 19.1 |
| Routing | **expo-router** v6 (file-based) | — |
| HTTP | **axios** + Bearer token interceptor | — |
| Secure storage | **expo-secure-store** (iOS Keychain / Android Keystore) | — |
| Payments | **@stripe/stripe-react-native** PaymentSheet | — |
| Push notifications | **expo-notifications** + Expo Push Service | — |
| GPS location | **expo-location** | — |
| Maps | **react-native-maps** | — |
| Haptics | **expo-haptics** | — |

**Pattern**: one Provider per concern (auth, cart, toast, theme, location). Each
exposes a custom hook (`useAuth`, `useCart`, etc.). The exposed functions are
memoized with `useCallback` and the context object with `useMemo` to avoid
re-render loops (a real issue that was hit and fixed — see §14).

### 4.3 Dashboard (TypeScript / Next.js)

| Component | Technology | Version |
|---|---|---|
| Framework | **Next.js** App Router | 14.2 |
| Language | **TypeScript** | 5.7 |
| Styling | **Tailwind CSS** v4 (`@theme` block, no config file) | — |
| Font | Inter (next/font/google) | — |
| HTTP | **axios** + Bearer interceptor | — |

The design uses a custom "coffee" palette defined in `globals.css` with `coffee-50`
→ `coffee-900` tokens. The UI is entirely in Romanian.

### 4.4 Infrastructure

| Component | Technology |
|---|---|
| Container orchestration | **Docker Compose** (one file for dev, one for prod) |
| Reverse proxy | **Nginx** alpine, SSL termination |
| SSL certificates | **Let's Encrypt** via **certbot** with auto-renewal (12h check) |
| Volumes | `pgdata`, `certbot-webroot`, `certbot-certs` (named volumes) |
| Operating system | Ubuntu (production server) |
| CI/CD | **GitHub Actions** — `test.yml` on a GitHub-hosted runner, `deploy.yml` on a self-hosted runner on the server |
| Domain | radu194.go.ro |

**Nginx quirk**: it uses `resolver 127.0.0.11` (Docker embedded DNS) with
variable-based `proxy_pass` so that nginx starts even when the upstream is not yet
healthy. This avoids a crash loop on deploy.

---

## 5. Data Model

11 PostgreSQL tables, 4 enum types, ~25 foreign keys, ~15 indexes.

### 5.1 Relational Diagram (simplified)

```
┌──────────┐         ┌──────────────┐
│  users   │1───────*│   orders     │*────1┐
│          │         │              │      │
│ role     │         │ status       │      │
│ loyalty  │         │ payment_int  │      ▼
│ credit   │         │ pickup_time  │   ┌──────────┐
└────┬─────┘         └──────┬───────┘   │locations │
     │1                     │1*         │  GPS     │
     │                      ▼           └──────────┘
     │              ┌──────────────┐
     │              │ order_items  │
     │              │ unit_price   │
     │              │ quantity     │
     │              └──────┬───────┘
     │                     │*
     │                     ▼
     │              ┌──────────┐
     │              │ products │
     │              └──────────┘
     │
     ├─*─── customer_profiles (1:1, computed by AI)
     ├─*─── sent_offers (1:N, AI generated)
     ├─*─── reward_redemptions (1:N)
     └─*─── staff_availability + generated_shifts (1:N, staff only)

┌──────────────────┐    ┌──────────────────┐
│ demand_forecasts │    │ promotion_rules  │
│ (location×prod×  │    │  Happy hour      │
│  date×hour)      │    │  Auto-suggested  │
└──────────────────┘    └──────────────────┘
```

### 5.2 Business Tables

| Table | Role | Primary key |
|---|---|---|
| `users` | Accounts (customer / staff / owner) | UUID |
| `locations` | The coffee shops, with GPS + opening_hours JSON | UUID |
| `products` | Catalog (coffee / tea / pastry / smoothie) | UUID |
| `orders` | Orders with a status enum + payment_status | UUID |
| `order_items` | Line items within an order | UUID |

### 5.3 Loyalty / AI Tables

| Table | Role | Written by |
|---|---|---|
| `customer_profiles` | Behavioral profile: favorite products, preferred hours, churn risk, segment label | CustomerIntelligenceAgent |
| `sent_offers` | History of personalized AI offers (welcome_back, loyalty_reward, happy_hour, upsell) | CustomerIntelligenceAgent |
| `demand_forecasts` | Quantity predictions per location × product × date × hour | DemandForecastAgent |
| `promotion_rules` | Happy Hour / promotion rules, with `auto_suggested=true` for AI suggestions | Owner / DemandForecastAgent |
| `rewards` | Rewards catalog (single product / bundle) with a cost in points | seed |
| `reward_redemptions` | Redemptions with a unique code (12 chars) and status (pending/applied/expired/cancelled) | RewardService |
| `staff_availability` | Weekly staff availability | Self-reported by staff |
| `generated_shifts` | The weekly generated schedule | ScheduleAgent |

### 5.4 Conventions

- **UUIDs everywhere** as primary keys — avoids leaking insertion order and makes
  client-side generation possible if ever needed.
- **`created_at` / `updated_at` as timezone-aware DateTime** (PostgreSQL `TIMESTAMPTZ`).
- **Enums via SQLAlchemy `Enum`** + raw SQL `DO $$ ... END $$` in migrations for
  idempotency (see §14 — a real bug involving `postgresql.ENUM` and `create_type=False`).
- **Soft delete on products** (`is_available=false`); hard delete everywhere else.

---

## 6. AI Agents

Four working agents. Inter-agent communication happens exclusively through
PostgreSQL tables — there is no RPC between agents.

### 6.1 Flow Diagram

```
ORDER COMPLETED ─sync─► CustomerIntelligenceAgent.compute_profile()
                              │
                              ▼
                       customer_profiles ◄──── ChatbotAgent.get_customer_profile()
                              │
                       (cron 07:00)
                              ▼
                    scan_churn_and_generate_offers()
                              │
                              ▼
                       sent_offers ──► Expo Push Service ──► customer's phone

CRON 22:00
       ▼
DemandForecastAgent.run_forecast()
       │
       ▼
demand_forecasts
       │
   ┌───┴─────────────┬──────────────────┐
   ▼                 ▼                  ▼
ScheduleAgent   Dashboard /inventar  Dashboard /preturi
(generated_     (demand heatmap)    (happy hour sugg.)
 shifts)
```

### 6.2 Agent 1 — ChatbotAgent (Barista AI)

**File**: `backend/app/agents/chatbot_agent.py`
**Endpoint**: `POST /api/v1/chat/`
**Model**: gpt-4o-mini, ~2,400 tokens/turn
**Trigger**: every user message

**Architecture**:

A LangChain tool-calling agent with a maximum of 5 iterations per message.
Conversational memory is in-memory (a global dict, 1h TTL) — it survives across
requests in the same process but is lost when the container restarts.

**Tools available to the LLM** (defined as closures with `db` and `user_id`
captured):

| Tool | Description |
|---|---|
| `get_menu(category?)` | Lists available products, optionally filtered |
| `get_order_history()` | Last 10 orders (for recommendations) |
| `get_locations()` | Active pickup locations |
| `suggest_nearest_location(lat, lng)` | Haversine distance |
| `place_order(location_id, items_json)` | Creates an order; populates a `payment_state` dict shared with chat() when a Stripe charge is needed |
| `get_customer_profile()` | Summary from customer_profiles (segment, favorite products) |

**Inline in-chat payment**: when `OrderService.create_order` returns a
`client_secret` (a Stripe charge is required), the agent propagates it to the
mobile app through `ChatResponse.payment_required = { order_id, client_secret,
amount }`. The mobile app automatically launches the `Stripe PaymentSheet` inside
the conversation, so the user never leaves the screen.

**Fallback**: if `OPENAI_API_KEY` is missing, the agent returns a static Romanian
message ("please contact a member of staff") instead of crashing.

### 6.3 Agent 2 — CustomerIntelligenceAgent

**File**: `backend/app/agents/customer_intelligence.py`
**Triggers**:
1. Synchronously, after every COMPLETED order (via `agent_orchestrator.on_order_completed`)
2. Daily cron at 07:00 (churn scan)
3. On every `GET /rewards/featured` request (6h cache)

**Three pipelines**:

#### Pipeline 1 — Profile computation (0 tokens, deterministic)

Aggregates order history in Python (SQLite-compatible for tests):

- `total_orders`, `total_spent`, `avg_order_value`
- `favorite_product_ids[]` (top 5 by total quantity)
- `favorite_category` (most ordered type)
- `preferred_hour_start/end` (top 2 hours from the histogram)
- `preferred_days[]` (days with >20% of the peak volume)
- `visit_frequency_days` (average interval between orders)
- `last_order_date`

Upserted into `customer_profiles` (unique key on `user_id`).

#### Pipeline 2 — Churn score (0 tokens, deterministic rule)

```python
if last_order_date is None or days_since < 7:
    churn_risk = 0.0
else:
    threshold = 1.5 * visit_frequency_days
    if days_since <= threshold:
        churn_risk = 0.0
    else:
        churn_risk = min(1.0, (days_since - threshold) / threshold)
```

Linear from `threshold` to `2 × threshold` → 0.0 to 1.0.

#### Pipeline 3 — Offer generation (~580 tokens/offer with the LLM, deterministic fallback)

Cron at 07:00: scans `customer_profiles WHERE churn_risk_score > 0.3`. For each
at-risk customer:
1. Checks `sent_offers` — if they received an offer in the last 7 days, skip
2. Calls `gpt-4o-mini` with the profile and asks for a personalized Romanian
   message with a discount
3. Saves it into `sent_offers` and sends a push notification via the Expo Push API
4. **Fallback**: if there is no API key, generates a Romanian template from code

**Generated segment labels** (real examples):
- `Latte devotee, mornings, Monday–Friday`
- `Cold Brew lover, afternoons, weekends`
- `Cappuccino devotee, anytime, any day`

#### Featured rewards (points shop personalization)

On the mobile Rewards screen, the agent re-ranks the catalog: 2 highlighted
products that match the customer profile. Cached for 6h per user_id, with the TTL
refreshed after every completed order.

### 6.4 Agent 3 — DemandForecastAgent

**File**: `backend/app/agents/demand_forecast_agent.py`
**Trigger**: daily cron at 22:00; manually via `POST /api/v1/forecasts/refresh`
**Model**: **NO LLM** — 100% deterministic, 0 tokens, 0 cost

**Algorithm**:

1. For each active location, load COMPLETED orders from the last 30 days
2. Group by `(day_of_week, hour_of_day, product_id)`
3. Compute `predicted_quantity = mean(observed_quantities_in_slot)`
4. `confidence = min(1.0, n_observations / 10)` — confidence saturates after 10
   observations
5. Upsert (location, product, target_date, hour) for the next 7 days

**Derived outputs** (all consumed by the owner dashboard):

| Endpoint | Computation | Used in |
|---|---|---|
| `GET /forecasts/demand` | Raw heatmap `{hour: predicted_quantity}` | `/inventar` page |
| `GET /forecasts/happy-hour` | Hours < 60% of the daily mean → suggest -15% | `/preturi` page |
| `compute_peak_hours()` (internal) | Hours >= 70th percentile | ScheduleAgent (peak awareness) |

The algorithm is deliberately simple — over 30 days of data, weekly seasonality is
captured naturally by grouping on `day_of_week`. ARIMA/Prophet were not used
because:
1. There is too little data for sophisticated models
2. Determinism makes debugging and reproducibility easier
3. Zero dependencies and zero runtime cost

### 6.5 Agent 4 — ScheduleAgent

**File**: `backend/app/agents/schedule_agent.py` + `services/schedule_service.py`
**Trigger**: `POST /api/v1/schedules/generate` (owner-initiated or a Thursday 20:00 cron)
**Model**: gpt-4o-mini only as a fallback (~3,500 tokens); 100% deterministic by default

**Deterministic algorithm (runs first)**:

1. Load `staff_availability` for the target week
2. For each staff member, intersect their availability with the `opening_hours` of
   their primary location
3. Apply **HARD** constraints:
   - Max 8h per shift
   - Max 40h per week per person
   - Min 8h rest between shifts on different days
   - No overlapping shifts on the same day
4. For each hour of the week, assign staff using a `least-hours-first` sort
   (fairness — whoever has fewer assigned hours gets the next slot)
5. On peak hours (from DemandForecast >= 70th percentile), try to assign 2 staff
   instead of 1
6. Cross-location staff (from another location) are used only when there is no
   other coverage

**Output**: `generated_shifts` (user × location × week × day × interval).

**LLM fallback**: runs only if the deterministic pass returns 0 shifts (an extreme
edge case). The LLM receives a structured prompt with the constraints; the JSON
response is validated server-side before being persisted.

### 6.6 Estimated Monthly Cost

| Agent | Approach | Monthly cost |
|---|---|---|
| ChatbotAgent | LLM gpt-4o-mini | ~$2.70 |
| CustomerIntelligence (profile + churn) | Deterministic | $0.00 |
| CustomerIntelligence (offer text) | LLM gpt-4o-mini | ~$0.15 |
| DemandForecastAgent | Deterministic | $0.00 |
| ScheduleAgent | Deterministic primary | ~$0.01 |
| **Total** | | **~$2.86/month** |

An "all-LLM" version would have cost ~$15–25/month. **Reduction: ~85%.**

---

## 7. Authentication and Security

### 7.1 JWT Flow

```
Mobile/Dashboard ──POST /users/login (email+password)──► FastAPI
                                                            │
                                                            ▼
                                              bcrypt verify (cost 12)
                                                            │
                                                            ▼
                              ◄────── JWT HS256 (sub=user_id, no expiry) ──┘
                              │
Stored in the Keychain (mobile) / localStorage (dashboard)
                              │
                              ▼
            All subsequent requests: Authorization: Bearer <token>
```

The JWT contains only `sub` (user_id). The role (`customer`/`staff`/`owner`) is
re-read from the DB on every request via the `CurrentUser` dependency. This allows
immediate revocation by changing the role in the DB.

### 7.2 Password Hashing

- `passlib[bcrypt]` with **bcrypt==4.0.1** pinned. Newer bcrypt versions are
  incompatible with passlib (warning + crash in some scenarios).
- Cost 12 (default).
- The password is never stored in plain text, not even in logs.

### 7.3 Permission Checks

Pattern: `if current_user.role != "owner": raise HTTPException(403)`. The check is
per-endpoint and explicit. There is no global authorization middleware — a
deliberate preference for explicit over implicit.

### 7.4 Stripe Webhook Hardening

The `/payments/webhook` endpoint verifies Stripe's **signature header** with
`STRIPE_WEBHOOK_SECRET`. Requests without a valid signature are rejected with a 400
before the payload is processed. This blocks an attacker who would send a fake
payload to mark orders as PAID.

### 7.5 Environment Variables

All secrets (Stripe keys, OpenAI key, JWT secret, DB password) live **only in env
vars**. Never hardcoded. In production they come from GitHub Secrets through the
deploy workflow; locally from `.env`.

---

## 8. Card Payments (Stripe)

### 8.1 PaymentIntent Flow

```
1. Mobile: POST /orders/  with items + location
                          │
                          ▼
2. Backend: OrderService.create_order()
   - Computes the gross from product prices
   - Applies the reward redemption (if any)
   - Applies credit_balance (debited immediately)
   - amount_due = gross - reward - credit
   - If amount_due > 0:
       order.status = AWAITING_PAYMENT
       Creates a Stripe PaymentIntent (amount=amount_due, currency=ron)
       Saves payment_intent_id on the order
       Returns client_secret
   - Otherwise:
       order.status = PENDING
       order.payment_status = PAID
                          │
                          ▼
3. Mobile: receives client_secret
   - Stripe PaymentSheet.initPaymentSheet({ paymentIntentClientSecret })
   - PaymentSheet.presentPaymentSheet() → the user enters card details
                          │
                          ▼
4. Stripe: confirms the payment
   - Sends a payment_intent.succeeded webhook to the backend
                          │
                          ▼
5. Backend: handle_succeeded_webhook
   - Verifies the signature
   - Finds the order by payment_intent_id
   - order.status = PENDING (from AWAITING_PAYMENT)
   - order.payment_status = PAID
   - order.amount_paid = amount_due
   - Sends a push notification to the customer
                          │
                          ▼
6. Staff dashboard shows the order in /orders as PENDING (new)
```

### 8.2 Operating Mode

- **Test mode** for now (Stripe keys `sk_test_...`). The path to live mode is
  documented in `TODO_PAYMENTS.md` (ToS/Privacy, idempotency keys, partial refunds).
- **Refund**: `POST /payments/refund/{id}` endpoint (owner) — Stripe refund plus
  restoration of credit_balance if it was used.
- **In-chat payment**: since commit `b1a90c2`, the AI chatbot can place an order
  and launch the PaymentSheet inline in the conversation (see §6.2).

### 8.3 Local Dev — Webhook Tunneling

```bash
stripe listen --forward-to localhost:8000/api/v1/payments/webhook
```

The Stripe CLI prints a temporary signing secret that goes into `.env` as
`STRIPE_WEBHOOK_SECRET`. It is never committed.

---

## 9. Loyalty and Rewards System

### 9.1 Earning Points

- **+1 point per 1 leu spent** (configurable).
- Points are granted **when the order is marked COMPLETED** (when the barista hands
  it over), not at payment time. This prevents fraud through pay-then-return.

### 9.2 Rewards Catalog

12 seeded rewards, two types:

- **SINGLE** — one free product (Espresso, Cappuccino, Latte, etc.) — 50–90 points
- **BUNDLE** — a combo (e.g. Morning Combo = Cappuccino + Croissant) — 220–480 points

AI personalization: on the mobile Rewards screen, CustomerIntelligenceAgent
highlights 2 rewards that match the profile.

### 9.3 Redemption Flow

```
1. Mobile: the user opens the Rewards shop → taps a reward
   POST /rewards/{id}/redeem → receives a unique code (12 chars)
                              │
                              ▼
2. Reward redemption: status=PENDING, expires_at=now+7days
                              │
                              ▼
3. Mobile: at checkout, the user pastes the code
                              │
                              ▼
4. OrderService.create_order: validates the code
   - Within a valid range (not expired, not used)
   - reward_discount = product.price (or discount_amount)
   - gross -= reward_discount (capped at gross — never pushed negative)
   - Marks redemption.status=APPLIED, links it to order_id
                              │
                              ▼
5. Points are deducted when the redemption becomes APPLIED
   (not at creation — this allows cancelling without penalty)
```

### 9.4 Cancelling a Redemption

If the user abandons the cart, `DELETE /rewards/redemption/{id}` restores the
points and marks the redemption CANCELLED.

---

## 10. Push Notifications

### 10.1 Registration

`mobile/lib/notifications.ts`:

```typescript
registerForPushNotifications()
  → Permissions.requestAsync()
  → Notifications.getExpoPushTokenAsync()
  → PUT /users/me { push_token: "ExponentPushToken[xxx]" }
```

### 10.2 When Notifications Are Sent

| Event | Mechanism |
|---|---|
| Order placed | Local notification (instant, on-device) |
| Status → READY | Push from the backend via the Expo Push API |
| AI re-engagement offer | 07:00 cron push via the Expo Push API |

### 10.3 Why Expo Push

A single wrapper over FCM (Android) + APNs (iOS). The backend sends one request to
Expo instead of managing two separate APIs. Latency is acceptable (~1–3 seconds).

---

## 11. CI/CD and Deployment

### 11.1 GitHub Actions Workflows

**`test.yml`** (runs on every push to any branch):
- Set up Python 3.12
- Install requirements
- `pytest -v` with SQLite

**`deploy.yml`** (runs on every push to `main`):
- Runs on a **self-hosted runner** (Ubuntu, on the production server itself)
- Generates `.env` from GitHub Secrets
- `docker compose -f docker-compose.prod.yml build`
- `docker compose run --rm backend alembic upgrade head`
- `docker compose up -d` for all services
- Reloads nginx
- Verifies `GET /health` → 200
- `docker image prune -f` cleanup

### 11.2 SSL / Let's Encrypt

`certbot` runs in Docker, checks the certificate every 12h and renews it
automatically when it has less than 30 days of validity left. The certificates and
the challenge webroot live in Docker named volumes that persist across deploys.

One-time initialization: `infrastructure/certbot/init-letsencrypt.sh` (run manually
on the first deploy).

### 11.3 Zero-Downtime Strategy

This is not true zero downtime — on deploy the backend/dashboard containers are
recreated (~10s of downtime). For a single-tenant academic project that is
acceptable. Serious production would need blue-green or a rolling update with an
orchestrator such as Kubernetes / Docker Swarm.

---

## 12. Testing

### 12.1 Backend (pytest)

- **175+ tests** as of the last check
- **SQLite (aiosqlite)** instead of PostgreSQL → fast execution (~80s for the whole
  suite)
- All fixtures are defined in `backend/tests/conftest.py`:
  - `clean_tables` (autouse): create_all + drop_all per test
  - `db_session`, `client` (httpx AsyncClient with ASGITransport)
  - `customer_user`, `staff_user`, `owner_user` + authenticated `*_client` variants
  - `sample_product`, `sample_location`
  - `mock_stripe` (autouse): stubs `PaymentService` to avoid network calls

### 12.2 Test Categories

| File | Category |
|---|---|
| `test_users.py` | Auth (register, login, /me, roles) + customer profile endpoint |
| `test_menu.py` | Product CRUD, category filtering |
| `test_orders.py` | Order placement, reward redemption, status updates |
| `test_payments.py` | Stripe flow (PaymentIntent + webhook + refund) |
| `test_rewards.py` | Catalog + redemption |
| `test_locations.py`, `test_availability.py` | Locations + staff availability |
| `test_schedule.py` | ScheduleAgent deterministic algorithm |
| `test_demand_forecast.py` | DemandForecastAgent aggregation |
| `test_customer_intelligence.py` | Profile computation + churn score |
| `test_featured_rewards.py` | Rewards personalization |
| `test_chat.py` | Chatbot endpoint + the place_order tool directly |
| `test_agent_orchestrator.py` | Orchestrator (on_order_completed) |
| `test_analytics.py` | Revenue, popular items |
| `test_seed_demo.py` | Idempotency + time-anchored seed |
| `test_health.py` | `/health` endpoint |

### 12.3 Frontend Type Checking

- `npx tsc --noEmit` on both mobile and dashboard after every change
- There are no UI unit tests (manual testing + strict types)

### 12.4 Deliberate Coverage Gap

- There are no end-to-end integration tests (Cypress / Playwright on the dashboard,
  Detox on mobile). Rationale: this is an academic project, and the maintenance cost
  outweighs the benefit.

---

## 13. Demo Seed and Presentation

`backend/app/scripts/seed_demo.py` — an idempotent script that builds a
presentation environment:

- 5 personas with distinct behavior: Anca (Latte devotee), Mihai (weekend warrior),
  Andrei (at-risk, for the Anti-Churn demo), Elena (new user), Vlad (power user with
  redemptions). All with the password `demo1234`.
- 60 days of order history per persona, deterministic via a per-email RNG seed
- "Live" orders in AWAITING_PAYMENT / PENDING / PREPARING / READY for the dashboard
- 3 `[DEMO] %` rules in promotion_rules (Happy Hour, Weekend Combo, Loyal Coffee)
- 3 personalized AI offers already sent (welcome_back for Andrei, etc.)
- Historical reward redemptions for Vlad and Anca
- Triggers CustomerIntelligenceAgent.compute_profile for every persona
- Triggers DemandForecastAgent.run_forecast → populates the heatmaps
- Deterministic generated shifts for the current week

**The key to idempotency**: timestamps are relative to `anchor = now()`. A demo
recorded six months from now will still show "ordered 2 days ago", not "ordered 8
months ago".

**Reset & recreate strategy**: deletes `*@demo.coffee` users, `[DEMO] %` promotions,
and all forecasts + shifts, then recreates everything. Re-runnable indefinitely.

```bash
docker compose exec backend python -m app.scripts.seed_demo
# or with a fixed anchor for reproducible testing:
docker compose exec backend python -m app.scripts.seed_demo --anchor 2026-09-01T12:00:00Z
```

---

## 14. Design Decisions and Trade-offs

### 14.1 Deterministic First, LLM Only When Needed

This choice is central to the agent architecture. Reasons:

1. **Cost** — one gpt-4o-mini call costs ~$0.0001. At 10,000 orders/month that is
   $1. At 100,000, $10. Deterministic is $0.
2. **Latency** — an LLM call takes 500–2000ms. SQL takes 10–50ms.
3. **Reproducibility** — deterministic bugs reproduce 100% of the time, LLM bugs
   30–70%.
4. **Debugging** — deterministic output can be inspected step by step.

The LLM steps in only where it adds real value: natural language (chatbot,
personalized offers) or edge cases (the schedule fallback).

### 14.2 Agent Communication Through the DB, Not RPC

Advantages:
- The execution trace stays inspectable in SQL (`SELECT * FROM customer_profiles`)
- The "consumer" agent does not need to know the "producer" agent's API signature
- Refactoring one agent does not break another
- An agent can be swapped for a different model without changing its consumers

Disadvantages:
- Latency: communication goes through a write + a read (vs. a direct RPC)
- Race condition risk if agents write the same row concurrently (mitigated by
  unique constraints)

### 14.3 Async Across the Whole Stack

No gevent / threading / executor — everything is natively async (FastAPI + asyncpg +
SQLAlchemy 2.0). A single uvicorn worker can serve hundreds of concurrent I/O-bound
requests. Trade-off: any blocking synchronous call inside a handler **blocks the
entire event loop**. This required special care with the Stripe SDK calls (the SDK
is synchronous) — they run in an executor only where strictly necessary.

### 14.4 Monorepo

All 3 applications (backend, mobile, dashboard) live in the same git repo with a
single Docker Compose setup. Advantages:
- Cross-cutting refactors (change one endpoint, refactor every client in a single PR)
- Exactly one deployed version at any moment
- Local setup: `docker compose up -d` and you are done

Disadvantages:
- CI runs tests for the whole repo even for a small PR touching a single application
  (partially mitigated — `test.yml` runs only the backend)

### 14.5 Real Bugs Encountered and Lessons Learned

Documented here because they have didactic value:

#### a. A mobile render loop caused by non-memoized functions in a Context

`refreshUser` in `AuthContext` was declared without `useCallback`. Any consumer that
had it in the deps of a `useFocusEffect` ended up in an infinite loop:
`refreshUser() → setUser → re-render AuthProvider → new refreshUser reference →
useFocusEffect deps changed → re-fire → ...`. It showed up as rapid flicker between
the spinner and the content. **Fix**: memoize every function in the provider with
`useCallback` and the context value with `useMemo`. Lesson: any function exposed
through a Context must be a stable reference.

#### b. Alembic `create_type=False` ignored by `postgresql.ENUM`

On a retry after a crash, the rewards migration failed with `DuplicateObjectError`.
The cause: `postgresql.ENUM` in SQLAlchemy 2.0 ignores the `create_type=False` flag
in the `_on_table_create` event handler when the type is detached from MetaData
(which is universally the case in Alembic migrations). **Fix**: raw SQL with
`DO $$ ... IF NOT EXISTS ... END $$` to create the type, plus
`postgresql.ENUM(create_type=False)` on the column. Lesson: where SQLAlchemy leaves
you stranded, raw SQL is your friend.

#### c. Three tables were missing from migrations entirely

`promotion_rules`, `customer_profiles`, and `sent_offers` had SQLAlchemy models but
no migrations. Tests passed (they use `Base.metadata.create_all`), production
crashed. **Fix**: a catch-up migration. Lesson: after every new model, run
`alembic revision --autogenerate` **immediately**. Adding a CI test that verifies
model↔migration sync is on the improvement list (see §15).

#### d. The chatbot's `place_order` unpacked a 3-tuple as a 2-tuple

`OrderService.create_order` returns `(order, client_secret, reward_discount)`, and
the chatbot unpacked it as `order, _ = ...`. The ValueError was caught by
`except Exception` and turned into a generic message. Lesson: test LangChain tools
directly, not just through a mock at the top-level method.

---

## 15. Known Limitations and Future Work

### 15.1 Stripe Is in Test Mode

The full list is in `TODO_PAYMENTS.md`. In short: ToS + Privacy URL, Apple Pay /
Google Pay domain validation, idempotency keys for retries, partial refunds in the UI.

### 15.2 Redis Is Installed but Not Actively Used

The Redis container is started in docker-compose but is not used for caching in any
way that matters. Possible directions:
- Cache for `featured_rewards` (currently in-memory per process, lost on restart)
- Rate limiting for the chatbot (anti-abuse)
- A job queue for push notifications (today they are sent synchronously in-request)

### 15.3 No UI Unit Tests

Recommendation for a future iteration: Detox on mobile + Playwright on the dashboard.

### 15.4 Basic Forecasting Algorithm

DemandForecastAgent uses a per-slot mean — it works but does not capture long
seasonal trends. The natural upgrade is Prophet or exponential smoothing once the
data reaches 90+ days.

### 15.5 No Model ↔ Migration Sync Check in CI

The bug in §14.5.c would have been caught by a simple test that:
1. Creates a clean DB
2. Runs `alembic upgrade head`
3. Compares the resulting schema with `Base.metadata.tables`

On the TODO list.

### 15.6 Zero-Downtime Deploy

See §11.3. For serious production: Kubernetes / Docker Swarm + blue-green.

### 15.7 Minimal Observability

Plain text logging. Metrics (Prometheus) and tracing (Jaeger / OTel) are missing.
For a chain of 10+ locations in production, observability would be a must-have.

### 15.8 No Admin UI for Every Table

The owner controls the menu, locations, staff, and promotion_rules through the
dashboard. But `rewards` (the catalog) and `sent_offers` can only be managed
through the seed script or code.

---

## 16. Appendices

### 16.1 Complete REST Endpoints

#### Auth & users

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/users/register` | — | New customer account |
| POST | `/api/v1/users/login` | — | JWT |
| GET | `/api/v1/users/me` | Yes | Current profile |
| PUT | `/api/v1/users/me` | Yes | Update profile (full_name, push_token) |
| GET | `/api/v1/users/me/profile` | Yes | Behavioral AI profile (CustomerProfile) |
| GET | `/api/v1/users/me/offers` | Yes | Active AI offers, optional `offer_type` filter |
| GET | `/api/v1/users/staff` | Owner | List staff |
| POST | `/api/v1/users/staff` | Owner | New staff account |
| PUT | `/api/v1/users/{id}/role` | Owner | Change role |
| PUT | `/api/v1/users/{id}/location` | Owner | Assign a location to a staff member |

#### Catalog & orders

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/menu/` | — | List products (filters: `?category=`, `?include_unavailable=`) |
| GET/POST/PUT/DELETE | `/api/v1/menu/[/{id}]` | Owner on write | Product CRUD |
| GET | `/api/v1/locations/` | — | List locations |
| POST/PUT | `/api/v1/locations/[/{id}]` | Staff | Mutate locations |
| POST | `/api/v1/orders/` | Yes | Place an order (returns `client_secret`) |
| GET | `/api/v1/orders/` | Yes | List (staff sees all, customers see only their own) |
| GET | `/api/v1/orders/{id}` | Yes | Details |
| PATCH | `/api/v1/orders/{id}/status` | Staff | Update status (triggers a push on `ready`) |

#### Payments

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/payments/webhook` | Stripe signature | Stripe webhook (signed) |
| POST | `/api/v1/payments/refund/{order_id}` | Owner | Refund |

#### AI & analytics

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/chat/` | Yes | Barista AI chatbot |
| GET | `/api/v1/forecasts/demand` | Staff | Prediction heatmap |
| GET | `/api/v1/forecasts/happy-hour` | Owner | Happy hour suggestions |
| POST | `/api/v1/forecasts/refresh` | Owner | Re-run the forecast agent |
| GET | `/api/v1/analytics/revenue` | Staff | Total revenue per interval |
| GET | `/api/v1/analytics/popular-items` | Staff | Top products |
| GET | `/api/v1/analytics/order-volume` | Staff | Volume + active orders |

#### Loyalty

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/v1/rewards/` | Yes | Catalog + points balance |
| GET | `/api/v1/rewards/featured` | Yes | 2 AI-personalized rewards |
| POST | `/api/v1/rewards/{id}/redeem` | Yes | Exchange points → code |
| DELETE | `/api/v1/rewards/redemption/{id}` | Yes | Cancel + restore points |

#### Promotions

| Method | Path | Auth | Description |
|---|---|---|---|
| GET/POST/PUT/DELETE | `/api/v1/promotions/[/{id}]` | Owner | Promotion rule CRUD |

#### Schedules & availability

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/v1/availability/` | Staff | Set weekly availability |
| GET | `/api/v1/availability/` | Staff | Own availability |
| GET | `/api/v1/availability/all` | Owner | All staff |
| POST | `/api/v1/schedules/generate` | Owner | Run ScheduleAgent |
| GET | `/api/v1/schedules/` | Staff | Weekly schedule |

### 16.2 Local Quick Start

```bash
# 1. Clone + .env
git clone https://github.com/radudeaconu/coffee-app
cd coffee-app
cp .env.example .env
# Edit .env (at minimum POSTGRES_PASSWORD, SECRET_KEY)

# 2. Start everything
docker compose up -d

# 3. Migrations
docker compose exec backend alembic upgrade head

# 4. Seed the catalog + demo data
docker compose exec backend python -m app.scripts.seed
docker compose exec backend python -m app.scripts.seed_demo

# 5. Access
# - Dashboard: http://localhost
# - API docs:  http://localhost:8000/docs
# - Mobile:    cd mobile && npm install && npx expo start --clear
```

### 16.3 Critical Environment Variables

| Variable | Used by | Note |
|---|---|---|
| `POSTGRES_USER` / `_PASSWORD` / `_DB` | postgres + backend | — |
| `SECRET_KEY` | backend (JWT) | Random 32+ chars |
| `OPENAI_API_KEY` | backend (chatbot + offer generation) | Optional — deterministic fallback if missing |
| `STRIPE_SECRET_KEY` / `_PUBLISHABLE_KEY` / `_WEBHOOK_SECRET` | backend + mobile | Test or live |
| `EXPO_PUBLIC_API_URL` | mobile | e.g. `https://radu194.go.ro/api/v1` |
| `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` | mobile | `pk_test_...` or `pk_live_...` |
| `NEXT_PUBLIC_API_URL` | dashboard | e.g. `https://radu194.go.ro/api/v1` |
| `ALLOWED_ORIGINS` | backend (CORS) | comma-separated |

### 16.4 Useful Commands

```bash
# Backend tests
cd backend && pytest -v

# Backend tests without docker
cd backend && pip install -r requirements.txt && pytest -v

# Mobile type check
cd mobile && npx tsc --noEmit

# Dashboard type check + build
cd dashboard && npx tsc --noEmit && npm run build

# New migration
docker compose exec backend alembic revision --autogenerate -m "description"
docker compose exec backend alembic upgrade head

# Follow backend logs live
docker compose logs -f backend

# Rebuild after changing requirements.txt
docker compose up -d backend --build

# Clean up local volumes (careful: deletes everything)
docker compose down -v
```

---

## License and Author

Academic project. Author: Radu Deaconu. Supervisor: [to be filled in]. University:
[to be filled in]. Year: 2026.

GitHub: [github.com/radudeaconu/coffee-app](https://github.com/radudeaconu/coffee-app)
