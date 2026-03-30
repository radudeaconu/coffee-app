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

- **`api/v1/`** — Route handlers (users, menu, orders, locations, analytics). Each file is a FastAPI `APIRouter`.
- **`api/deps.py`** — Shared FastAPI dependencies: `DbSession` (annotated type), `CurrentUser` (JWT-authenticated user), `get_current_user`.
- **`services/`** — Business logic layer. Routers delegate to services (`UserService`, `MenuService`, `OrderService`, `LocationService`).
- **`schemas/`** — Pydantic request/response models (`user.py`, `token.py`, `product.py`, `order.py`, `location.py`). Use `ConfigDict(from_attributes=True)` for SQLAlchemy serialization.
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

- **`app/_layout.tsx`** — Root layout wraps `AuthProvider` → `CartProvider` → `RootNavigator`. Redirects to auth or tabs based on login state.
- **`app/(auth)/`** — Login and register screens with real form state and API calls.
- **`app/(tabs)/`** — Tab navigator: Home, Menu, Orders, Profile. Cart badge icon in header.
- **`app/product/[id].tsx`** — Product detail screen with quantity selector and Add to Cart.
- **`app/cart.tsx`** — Cart screen with quantity controls, location picker, and place order.
- **`lib/auth.ts`** — `AuthProvider` context: signIn, signUp, signOut. Persists JWT in SecureStore.
- **`lib/cart.ts`** — `CartProvider` context: addItem, removeItem, updateQuantity, clearCart, getTotal.
- **`lib/api.ts`** — Axios instance with base URL from `EXPO_PUBLIC_API_URL` env var. Auto-attaches Bearer token from SecureStore.
- **`.env`** — Set `EXPO_PUBLIC_API_URL` to backend URL (e.g., `https://radu194.go.ro/api/v1`).

## Dashboard Structure

The Next.js 14 staff dashboard lives in `dashboard/` using the App Router with Tailwind CSS v4:

- **`app/login/page.tsx`** — Login page (wraps its own `AuthProvider` since it's outside the dashboard layout).
- **`app/(dashboard)/layout.tsx`** — Authenticated layout: `AuthProvider` → `AuthGuard` → `Sidebar` + main content area.
- **`app/(dashboard)/dashboard/page.tsx`** — Overview with stat cards (revenue, orders, active, top product) + recent orders table.
- **`app/(dashboard)/orders/page.tsx`** — Order management with status filter chips, quick status updates, detail modal, 30s auto-refresh.
- **`app/(dashboard)/menu/page.tsx`** — Product grid with category tabs, CRUD modals, availability toggle.
- **`app/(dashboard)/settings/page.tsx`** — Profile editing + staff management (owner) + location management (owner).
- **`app/(dashboard)/analytics/page.tsx`** — Placeholder (analytics shown on dashboard overview).
- **`lib/auth-context.tsx`** — `AuthProvider` with `login()`, `logout()`, validates staff/owner role. Token in localStorage.
- **`lib/api.ts`** — Axios instance. Uses `/api/v1` (relative) in production, `NEXT_PUBLIC_API_URL` env var for local dev.
- **`lib/types.ts`** — TypeScript interfaces for `User`, `Product`, `Order`, `OrderItem`, `Location`.
- **`components/`** — `sidebar.tsx`, `auth-guard.tsx`, `stat-card.tsx`, `order-status-badge.tsx`, `order-detail-modal.tsx`, `product-form-modal.tsx`, `confirm-dialog.tsx`, `location-form-modal.tsx`, `staff-form-modal.tsx`.

For local development, create `dashboard/.env.local` with `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`.

## Key Patterns

- **Adding a new model**: Create in `models/`, import in `models/__init__.py`, then generate migration. Do NOT import models in `db/base.py` (circular import risk).
- **Adding a new API route**: Create router file in `api/v1/`, include it in `api/v1/router.py`.
- **Adding a new schema**: Create in `schemas/`, use `ConfigDict(from_attributes=True)` for ORM models.
- **Auth-protected routes**: Use `CurrentUser` dependency from `api/deps.py`. Role checks: `current_user.role in ("staff", "owner")`.
- **Environment variables**: All config via env vars, never hardcoded. `.env` for local, GitHub Secrets for production.
- **Docker networking**: In `docker-compose.prod.yml`, nginx uses `resolver 127.0.0.11` with variable-based proxy_pass for runtime DNS resolution (avoids startup crashes if containers aren't ready).
- **bcrypt pinning**: `bcrypt==4.0.1` is required for passlib compatibility. Do not upgrade without testing.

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
| GET | `/api/v1/users/me` | Yes | Current user profile |
| PUT | `/api/v1/users/me` | Yes | Update profile |
| GET | `/api/v1/users/staff` | Owner | List staff/owner users |
| POST | `/api/v1/users/staff` | Owner | Create staff account |
| PUT | `/api/v1/users/{id}/role` | Owner | Change user role |
| GET | `/api/v1/menu/` | No | List products (`?category=`, `?include_unavailable=`) |
| GET | `/api/v1/menu/{id}` | No | Get product |
| POST | `/api/v1/menu/` | No | Create product |
| PUT | `/api/v1/menu/{id}` | No | Update product |
| DELETE | `/api/v1/menu/{id}` | No | Soft-delete product |
| GET | `/api/v1/orders/` | Yes | List orders (staff sees all, customers see own) |
| POST | `/api/v1/orders/` | Yes | Place order |
| GET | `/api/v1/orders/{id}` | Yes | Get order details |
| PATCH | `/api/v1/orders/{id}/status` | Staff | Update order status |
| GET | `/api/v1/locations/` | No | List locations |
| GET | `/api/v1/locations/{id}` | No | Get location |
| POST | `/api/v1/locations/` | Staff | Create location |
| PUT | `/api/v1/locations/{id}` | Staff | Update location |
| GET | `/api/v1/analytics/revenue` | Staff | Revenue totals (`?start_date=`, `?end_date=`) |
| GET | `/api/v1/analytics/popular-items` | Staff | Top products by order volume |
| GET | `/api/v1/analytics/order-volume` | Staff | Order counts + active orders |
