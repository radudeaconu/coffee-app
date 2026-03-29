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

## Key Patterns

- **Adding a new model**: Create in `models/`, import in `models/__init__.py`, then generate migration. Do NOT import models in `db/base.py` (circular import risk).
- **Adding a new API route**: Create router file in `api/v1/`, include it in `api/v1/router.py`.
- **Adding a new schema**: Create in `schemas/`, use `ConfigDict(from_attributes=True)` for ORM models.
- **Auth-protected routes**: Use `CurrentUser` dependency from `api/deps.py`. Role checks: `current_user.role in ("staff", "owner")`.
- **Environment variables**: All config via env vars, never hardcoded. `.env` for local, GitHub Secrets for production.
- **Docker networking**: In `docker-compose.prod.yml`, nginx uses `resolver 127.0.0.11` with variable-based proxy_pass for runtime DNS resolution (avoids startup crashes if containers aren't ready).
- **bcrypt pinning**: `bcrypt==4.0.1` is required for passlib compatibility. Do not upgrade without testing.

## Deployment

- Push to `main` triggers `.github/workflows/deploy.yml` on the self-hosted runner.
- The runner checks out code, creates `.env` from GitHub Secrets, builds images, runs migrations, and starts containers.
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
| GET | `/api/v1/menu/` | No | List products (optional `?category=`) |
| GET | `/api/v1/menu/{id}` | No | Get product |
| POST | `/api/v1/menu/` | No | Create product |
| GET | `/api/v1/orders/` | Yes | List user's orders |
| POST | `/api/v1/orders/` | Yes | Place order |
| GET | `/api/v1/orders/{id}` | Yes | Get order details |
| PATCH | `/api/v1/orders/{id}/status` | Staff | Update order status |
| GET | `/api/v1/locations/` | No | List locations |
| POST | `/api/v1/locations/` | Staff | Create location |
