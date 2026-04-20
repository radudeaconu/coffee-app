# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Coffee chain management platform monorepo: customer mobile app (Expo), staff dashboard (Next.js), Python backend (FastAPI), and AI agents (LangChain). Deployed on an Ubuntu server via self-hosted GitHub Actions runner with Docker Compose.

## Architecture

```
Mobile (Expo :8081) ──┐
Dashboard (Next.js :3000) ─┤── Nginx (:80/:443) ── FastAPI (:8000) ── PostgreSQL / Redis
```

Nginx routes `/api/*` → backend, `/` → dashboard. SSL via Let's Encrypt with auto-renewal.

## Workflow după orice modificare de cod

**OBLIGATORIU după fiecare modificare de cod** — indiferent de mărimea task-ului:

1. **Testare** — Rulează `pytest -v` (backend) și `npx tsc --noEmit` (frontend) pentru a verifica că nu s-a stricat nimic.
2. **Commit** — Creează un commit descriptiv imediat ce testele trec.
3. **Push** — Fă push la `origin main` imediat după commit.

Nu acumula modificări fără commit+push. Fiecare sesiune de lucru trebuie să se termine cu codul sincronizat pe remote.

> Plățile cu cardul (Stripe, **test mode**): pentru webhook local folosește `stripe listen --forward-to localhost:8000/api/v1/payments/webhook` și pune semnătura primită în `STRIPE_WEBHOOK_SECRET`. Cerințele înainte de live mode sunt în [`TODO_PAYMENTS.md`](TODO_PAYMENTS.md).

## Revizuire cu Codex după cod complex

**OBLIGATORIU pentru taskuri mari sau logică complexă** (agenți AI, scheduling, autentificare, validări, operații pe baza de date):

După ce ai scris codul și testele trec, rulează Codex cu skill-ul `skill-codex:codex` pentru a verifica:
- **Vulnerabilități de securitate** (injection, auth bypass, date exposure)
- **Bug-uri logice subtile** (edge cases, race conditions, off-by-one)
- **Îmbunătățiri de performanță** sau simplificări

Comandă Codex în modul `read-only` (nu modifică codul, doar analizează):
```
model: gpt-5.3-codex, reasoning: high, sandbox: read-only
prompt: "Review the following files for security vulnerabilities, logic bugs, and improvements: [lista fișierelor modificate]"
```

Aplică sugestiile relevante, apoi rulează din nou testele și fă commit+push.

## Workflow pentru taskuri mari

Taskurile mari (feature-uri noi, redesign, refactoring) se abordează astfel:

1. **Planificare** — Creează un plan detaliat cu faze/pași înainte de a scrie cod. Folosește agentul Plan sau modul plan. Identifică fișierele critice, dependențele între pași și ordinea corectă.
2. **Implementare incrementală** — Lucrează pe faze mici, nu tot odată. Fiecare fază trebuie să fie funcțională independent.
3. **Testare după fiecare pas** — Rulează `pytest -v` (backend) și `npx tsc --noEmit` (frontend) după fiecare fază pentru a verifica că nu s-a stricat nimic.
4. **Revizuire Codex** — Pentru faze cu logică complexă, rulează Codex în read-only pentru securitate și bug-uri (vezi secțiunea de mai sus).
5. **Commit + Push după fiecare pas** — Creează un commit descriptiv și fă push imediat ce testele trec. Nu acumula mai multe faze fără să sincronizezi cu remote-ul.

## Common Commands

```bash
# Start all services locally
cp .env.example .env
docker compose up -d

# Run database migrations
docker compose exec backend bash -c "alembic revision --autogenerate -m 'description'"
docker compose exec backend bash -c "alembic upgrade head"

# Rebuild backend after dependency changes
docker compose up -d backend --build

# View logs
docker compose logs -f backend

# Seed database with sample data (locations + products)
docker compose exec backend python -m app.scripts.seed

# Run backend tests (uses SQLite, no Docker needed)
cd backend && pip install -r requirements.txt && pytest -v

# Mobile development (not containerized)
cd mobile && npm install && npx expo start --clear

# Dashboard development (outside Docker)
cd dashboard && npm install && npm run dev

# Production deploy happens automatically on push to main
# Manual production commands on server:
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml exec backend python -m app.scripts.seed
docker compose -f docker-compose.prod.yml logs -f nginx
```

## Backend Structure

The FastAPI backend lives in `backend/app/` and follows a layered pattern:

- **`api/v1/`** — Route handlers (users, menu, orders, locations, analytics, availability). Each file is a FastAPI `APIRouter`.
- **`api/deps.py`** — Shared FastAPI dependencies: `DbSession` (annotated type), `CurrentUser` (JWT-authenticated user), `get_current_user`.
- **`services/`** — Business logic layer. Routers delegate to services (`UserService`, `MenuService`, `OrderService`, `LocationService`, `AvailabilityService`, `NotificationService`).
- **`schemas/`** — Pydantic request/response models (`user.py`, `token.py`, `product.py`, `order.py`, `location.py`, `availability.py`). Use `ConfigDict(from_attributes=True)` for SQLAlchemy serialization.
- **`models/`** — SQLAlchemy 2.0 models using `Mapped[]` type annotations, UUID primary keys. All models are imported in `models/__init__.py`. Alembic discovers them via `import app.models` in `alembic/env.py`.
- **`agents/`** — LangChain agent stubs (recommendation, stock, flow, chatbot). Not yet wired to routes.
- **`scripts/seed.py`** — Seed script that inserts sample locations and products. Idempotent (skips if data exists).
- **`core/config.py`** — Pydantic Settings. `DATABASE_URL` is a computed property from individual PG vars.
- **`core/security.py`** — JWT (HS256 via python-jose) and bcrypt password hashing (passlib with bcrypt==4.0.1).
- **`db/session.py`** — Async engine and session factory. Use `get_db()` dependency for request-scoped sessions.
- **`db/base.py`** — `DeclarativeBase` only. Does NOT import models (avoids circular imports).

All database access is async (asyncpg + SQLAlchemy async). The backend Dockerfile sets `PYTHONPATH=/app`.

### Testing

Tests live in `backend/tests/` and use pytest + pytest-asyncio with SQLite (aiosqlite) instead of Postgres for speed. Config is in `backend/pyproject.toml` (`asyncio_mode = "auto"`).

- **`conftest.py`** — Fixtures: `clean_tables` (autouse, creates/drops tables per test), `db_session`, `client` (httpx `AsyncClient` with ASGI transport), `customer_client`/`staff_client`/`owner_client` (pre-authenticated), `sample_product`/`sample_location` (seed data).
- **Test files** — `test_users.py`, `test_menu.py`, `test_orders.py`, `test_locations.py`, `test_analytics.py`, `test_health.py`. Integration tests that hit the API via httpx, not unit tests of services.
- The `get_db` dependency is overridden in fixtures to use the SQLite test session.
- When tests need multiple roles in one test, pass `headers=_auth_headers(user)` per-request instead of using the `*_client` fixtures (they share the same underlying client).

## Mobile Structure

The Expo (SDK 54) mobile app lives in `mobile/` using expo-router v6 file-based navigation:

- **`app/_layout.tsx`** — Root layout wraps `AuthProvider` → `CartProvider` → `ToastProvider` → `RootNavigator`. Redirects to auth or tabs based on login state. Shows a branded loading spinner during auth check.
- **`app/(auth)/`** — Login and register screens with real form state and API calls.
- **`app/(tabs)/`** — Tab navigator: Acasă, Meniu, Comenzi, AI, Profil. Cart badge icon in header.
- **`app/(tabs)/ai.tsx`** — AI tab with 6 agent cards (Fidelizare + Operațional), each navigable to placeholder screens.
- **`app/agents/`** — 6 placeholder screens for AI agents with mock data and "Disponibil în curând" badge.
- **`app/product/[id].tsx`** — Product detail screen with quantity selector and Add to Cart (toast confirmation).
- **`app/cart.tsx`** — Cart screen with quantity controls, "Alege ora de ridicare" button.
- **`app/checkout.tsx`** — Location picker, day toggle (Azi/Mâine), 15-minute time grid (08:00–18:00).
- **`app/order-confirmation.tsx`** — Order number, location, pickup time, "Vei primi o notificare" message.
- **`lib/auth.ts`** — `AuthProvider` context: signIn, signUp, signOut. Persists JWT in SecureStore. Includes `loyalty_points` on User type.
- **`lib/cart.ts`** — `CartProvider` context: addItem, removeItem, updateQuantity, clearCart, getTotal.
- **`lib/api.ts`** — Axios instance with base URL from `EXPO_PUBLIC_API_URL` env var. Auto-attaches Bearer token from SecureStore.
- **`lib/toast.ts`** — ToastProvider context with `showToast(message)`, auto-dismiss after 2s.
- **`lib/notifications.ts`** — Push notification registration (Expo Push API), local notification helper.
- **`components/toast.tsx`** — Animated toast component at bottom of screen.
- **`.env`** — Set `EXPO_PUBLIC_API_URL` to backend URL (e.g., `https://radu194.go.ro/api/v1`).

### Ecrane principale

- **Autentificare** (login / cont nou) → **Home**
- **Home** — search bar, secțiune "Populare azi", categorii filtrabile
- **Meniu** — search + category chips, product grid
- **Coș** — gestionare produse, cantități, total
- **Checkout** — selectare locație + oră pick-up din grile 15 minute (08:00–18:00)
- **Confirmare comandă** — număr comandă, locație, ora ridicare
- **Profil** — puncte loyalty, deconectare
- **AI** — 6 agenți AI cu ecrane placeholder (Profil Client, Oferte Dinamice, Anti-Churn, Inventar Predictiv, Planificare Ture, Prețuri Dinamice)

### Workflow client (pas cu pas)

1. Deschide app → Autentificare
2. Răsfoiește meniu → Filtrează categorie → Adaugă în coș (toast confirmare)
3. Merge la coș → Modifică cantități → Apasă "Alege ora de ridicare"
4. Selectează interval orar → Plasează comanda
5. Primește push notification cu numărul comenzii
6. Vine la locație la ora aleasă → Arată codul → Ridică comanda
7. Sistemul marchează "Ridicat" → Se adaugă puncte loyalty → Review opțional

### Statusuri comandă

`Nouă` → `În preparare` → `Gata de ridicare` → `Ridicată` (sau `Anulată`)

### Notificări push (3 momente)

- La plasarea comenzii: confirmare + număr comandă (notificare locală)
- Când barista marchează "Gata": "Comanda ta e pregătită!" (push din backend via Expo Push API)
- Reminder cu 10 min înainte de ora aleasă (deferred)

## Dashboard Structure

The Next.js 14 staff dashboard lives in `dashboard/` using the App Router with Tailwind CSS v4. UI is in Romanian with a coffee-brown design system (#6F4E37 primary, `coffee-50` to `coffee-900` tokens defined in `globals.css` via `@theme`).

- **`app/globals.css`** — Tailwind v4 `@theme` block with coffee color palette, Inter font, cream background.
- **`app/layout.tsx`** — Root layout with Inter font (next/font/google), `lang="ro"`.
- **`app/login/page.tsx`** — Login page with coffee-themed gradient background.
- **`app/(dashboard)/layout.tsx`** — Authenticated layout: `AuthProvider` → `AuthGuard` → `Sidebar` + main content area.
- **`app/(dashboard)/dashboard/page.tsx`** — Overview with stat cards (venit, comenzi, active, produs popular) + comenzi recente + produse populare.
- **`app/(dashboard)/orders/page.tsx`** — Order management with Romanian status filter chips, quick status updates, detail modal, 30s auto-refresh.
- **`app/(dashboard)/menu/page.tsx`** — Product grid with category tabs, CRUD modals, availability toggle.
- **`app/(dashboard)/analytics/page.tsx`** — Bar charts (top produse), revenue table with real API data.
- **`app/(dashboard)/settings/page.tsx`** — Profil editing + staff management (owner) + location management (owner).
- **`app/(dashboard)/inventar/page.tsx`** — (Owner) Agent 4: Inventar Predictiv — stock levels, auto-order suggestions, critical alerts (mock data).
- **`app/(dashboard)/ture/page.tsx`** — (Owner) Agent 5: Planificare Ture — weekly schedule grid, barista assignments, volume heatmap (mock data).
- **`app/(dashboard)/preturi/page.tsx`** — (Owner) Agent 6: Prețuri Dinamice — Happy Hour status, promotions, price elasticity (mock data).
- **`app/(dashboard)/turele-mele/page.tsx`** — (Staff) Current week shifts + interactive availability grid for next week. Day headers are toggle buttons to select/deselect all hours for that day. Saves to `POST /availability/`.
- **`lib/auth-context.tsx`** — `AuthProvider` with `login()`, `logout()`, validates staff/owner role. Token in localStorage.
- **`lib/api.ts`** — Axios instance. Uses `/api/v1` (relative) in production, `NEXT_PUBLIC_API_URL` env var for local dev.
- **`lib/types.ts`** — TypeScript interfaces for `User`, `Product`, `Order`, `OrderItem`, `Location`, `StaffAvailability`.
- **`components/sidebar.tsx`** — Dark coffee-900 sidebar with role-based navigation (staff sees "Turele Mele", owner sees AI agent pages under "Agenti AI" section).
- **`components/`** — `auth-guard.tsx`, `stat-card.tsx`, `order-status-badge.tsx`, `order-detail-modal.tsx`, `product-form-modal.tsx`, `confirm-dialog.tsx`, `location-form-modal.tsx`, `staff-form-modal.tsx`.

For local development, create `dashboard/.env.local` with `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`.

## Key Patterns

- **Adding a new model**: Create in `models/`, import in `models/__init__.py`, then generate migration. Do NOT import models in `db/base.py` (circular import risk).
- **Adding a new API route**: Create router file in `api/v1/`, include it in `api/v1/router.py`.
- **Adding a new schema**: Create in `schemas/`, use `ConfigDict(from_attributes=True)` for ORM models.
- **Auth-protected routes**: Use `CurrentUser` dependency from `api/deps.py`. Role checks: `current_user.role in ("staff", "owner")`.
- **Environment variables**: All config via env vars, never hardcoded. `.env` for local, GitHub Secrets for production.
- **Docker networking**: In `docker-compose.prod.yml`, nginx uses `resolver 127.0.0.11` with variable-based proxy_pass for runtime DNS resolution (avoids startup crashes if containers aren't ready).
- **bcrypt pinning**: `bcrypt==4.0.1` is required for passlib compatibility. Do not upgrade without testing.
- **Currency**: `lei` (RON) throughout both mobile and dashboard. Not `$`.

## CI/CD

- **Tests**: `.github/workflows/test.yml` runs `pytest` on every push (all branches) and every PR to main. Uses Python 3.12 + SQLite on `ubuntu-latest` (GitHub-hosted runners).
- **Deploy**: `.github/workflows/deploy.yml` triggers on push to `main` on the self-hosted runner. Creates `.env` from GitHub Secrets, builds images, runs migrations, starts containers.
- SSL certs are in Docker named volumes (`certbot-certs`, `certbot-webroot`) and persist across deploys.
- `infrastructure/certbot/init-letsencrypt.sh` is a one-time script for initial cert provisioning.
- Production domain: `radu194.go.ro`

## API Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | `/api/v1/users/register` | No | Create account |
| POST | `/api/v1/users/login` | No | Get JWT token |
| GET | `/api/v1/users/me` | Yes | Current user profile (includes loyalty_points) |
| PUT | `/api/v1/users/me` | Yes | Update profile (full_name, push_token) |
| GET | `/api/v1/users/staff` | Owner | List staff/owner users |
| POST | `/api/v1/users/staff` | Owner | Create staff account |
| PUT | `/api/v1/users/{id}/role` | Owner | Change user role |
| GET | `/api/v1/menu/` | No | List products (`?category=`, `?include_unavailable=`) |
| GET | `/api/v1/menu/{id}` | No | Get product |
| POST | `/api/v1/menu/` | No | Create product |
| PUT | `/api/v1/menu/{id}` | No | Update product |
| DELETE | `/api/v1/menu/{id}` | No | Soft-delete product |
| GET | `/api/v1/orders/` | Yes | List orders (staff sees all, customers see own) |
| POST | `/api/v1/orders/` | Yes | Place order (with pickup_time) |
| GET | `/api/v1/orders/{id}` | Yes | Get order details |
| PATCH | `/api/v1/orders/{id}/status` | Staff | Update order status (triggers push on "ready") |
| GET | `/api/v1/locations/` | No | List locations |
| GET | `/api/v1/locations/{id}` | No | Get location |
| POST | `/api/v1/locations/` | Staff | Create location |
| PUT | `/api/v1/locations/{id}` | Staff | Update location |
| GET | `/api/v1/analytics/revenue` | Staff | Revenue totals (`?start_date=`, `?end_date=`) |
| GET | `/api/v1/analytics/popular-items` | Staff | Top products by order volume |
| GET | `/api/v1/analytics/order-volume` | Staff | Order counts + active orders |
| POST | `/api/v1/availability/` | Staff/Owner | Set weekly availability (replaces existing for that week) |
| GET | `/api/v1/availability/` | Staff/Owner | Get own availability (`?week_start_date=`) |
| GET | `/api/v1/availability/all` | Owner | Get all staff availability (`?week_start_date=`) |

## Arhitectura Agenților AI

Agenții sunt organizați în două categorii și două layere de execuție.

### Categoria A — Fidelizare clienți (3 agenți)

**Agent 1: Profil Client**
- Rol: Construiește profil dinamic per client
- Input: Istoric comenzi, ore preferate, frecvență, răspuns la oferte anterioare, meteo în momentul comenzii
- Output: Segment comportamental (ex: "Latte devotee, dimineți, luni–joi"), sensibilitate preț, scor risc churn
- Rulează: după fiecare comandă plasată (async)

**Agent 2: Oferte Dinamice**
- Rol: Generează și trimite oferte personalizate
- Input: Profil din Agent 1 + stoc curent + ora și ziua curentă
- Output: Push notification sau in-app banner personalizat
- Exemplu: "Bună dimineața, Alex! Cappuccino-ul tău preferat e -20% până la 9:00."
- Rulează: dimineața (07:45) și în funcție de comportament real-time

**Agent 3: Anti-Churn**
- Rol: Detectează și reactivează clienți inactivi
- Trigger: >7 zile fără comandă (ajustat la frecvența istorică normală)
- Input: Zile de la ultima comandă, frecvența normală, CLV (Customer Lifetime Value)
- Output: Mesaj personalizat de reactivare + ofertă
- Exemplu: "Ne-e dor de tine! Revino cu un Cold Brew gratuit — doar azi."

### Categoria B — Eficiență operațională (3 agenți)

**Agent 4: Inventar Predictiv**
- Rol: Prezice consumul și comandă automat stocuri
- Input: Comenzi ultimele 30 zile, sezonalitate, evenimente locale, prognoză meteo
- Output: Comandă automată furnizori + alerte stoc critic
- Exemplu: "Comandă automată: lapte ovăz +15kg, boabe espresso +3kg"
- Rulează: zilnic la 22:00
- Dashboard: `/inventar` — stock levels, auto-order suggestions, critical alerts (owner only)

**Agent 5: Planificare Ture**
- Rol: Optimizează programul bariștilor pe baza volumului previzionat și disponibilității
- Input: Heatmap comenzi per oră/zi, disponibilitate angajați (din `/availability/`), output Agent 4
- Output: Program săptămânal optimizat per locație
- Exemplu: "Luni 8–10: 2 bariști · 10–14: 1 barista · Vineri 17–19: 3 bariști"
- Rulează: joi seara pentru săptămâna următoare
- Dashboard owner: `/ture` — weekly schedule grid, barista assignments, volume heatmap
- Dashboard staff: `/turele-mele` — current week shifts + interactive availability grid for next week

**Agent 6: Prețuri Dinamice**
- Rol: Ajustează prețuri/oferte real-time pentru a maximiza vânzările
- Input: Comenzi active ultimele 30 min, stoc disponibil, elasticitate preț per segment
- Output: Activare/dezactivare automată "Happy Hour" și promoții contextuale
- Exemplu: 14:00–16:00 volum mic → Happy Hour -15% automat → +34% comenzi
- Rulează: continuu, evaluare la fiecare 15 minute
- Dashboard: `/preturi` — Happy Hour status, promotions, price elasticity table (owner only)

### Orchestrare agenți (flux date)

```
Date brute (comenzi, stoc, meteo)
       ↓
Layer 1 — Profil & Date:
  Agent 1 (Profil Client) → Agent 3 (Anti-Churn)
  Agent 4 (Inventar)      → Agent 5 (Ture)
       ↓
Layer 2 — Acțiune:
  Agent 2 (Oferte Dinamice)
  Agent 6 (Prețuri Dinamice)
       ↓
Outputs:
  Push notifications personalizate
  In-app bannere oferte
  Program bariști
  Comenzi automate stoc
```
