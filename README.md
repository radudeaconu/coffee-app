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
