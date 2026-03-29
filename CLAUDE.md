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

# Mobile development (not containerized)
cd mobile && npm install && npx expo start

# Dashboard development (outside Docker)
cd dashboard && npm install && npm run dev

# Production deploy happens automatically on push to main
# Manual production commands on server:
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml logs -f nginx
```

## Backend Structure

The FastAPI backend lives in `backend/app/` and follows a layered pattern:

- **`api/v1/`** — Route handlers (orders, menu, users, analytics). Each file is a FastAPI `APIRouter`.
- **`services/`** — Business logic layer. Routers delegate to services. Currently stubs with TODOs.
- **`models/`** — SQLAlchemy 2.0 models using `Mapped[]` type annotations, UUID primary keys. All models must be imported in `db/base.py` for Alembic autogenerate to detect them.
- **`agents/`** — LangChain agent stubs (recommendation, stock, flow, chatbot). Not yet wired to routes.
- **`core/config.py`** — Pydantic Settings. `DATABASE_URL` is a computed property from individual PG vars.
- **`core/security.py`** — JWT (HS256 via python-jose) and bcrypt password hashing.
- **`db/session.py`** — Async engine and session factory. Use `get_db()` dependency for request-scoped sessions.
- **`api/deps.py`** — Shared FastAPI dependencies: `DbSession` (annotated type), `get_current_user` (JWT auth).

All database access is async (asyncpg + SQLAlchemy async). The backend Dockerfile sets `PYTHONPATH=/app`.

## Key Patterns

- **Adding a new model**: Create in `models/`, import in `models/__init__.py` AND `db/base.py`, then generate migration.
- **Adding a new API route**: Create router file in `api/v1/`, include it in `api/v1/router.py`.
- **Environment variables**: All config via env vars, never hardcoded. `.env` for local, GitHub Secrets for production.
- **Docker networking**: In `docker-compose.prod.yml`, nginx uses `resolver 127.0.0.11` with variable-based proxy_pass for runtime DNS resolution (avoids startup crashes if containers aren't ready).

## Deployment

- Push to `main` triggers `.github/workflows/deploy.yml` on the self-hosted runner.
- The runner checks out code, creates `.env` from GitHub Secrets, builds images, runs migrations, and starts containers.
- SSL certs are in Docker named volumes (`certbot-certs`, `certbot-webroot`) and persist across deploys.
- `infrastructure/certbot/init-letsencrypt.sh` is a one-time script for initial cert provisioning.
- Production domain: `radu194.go.ro`
