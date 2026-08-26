# Coffee Chain — platformă de management cu agenți AI

[English](README.md) · **Română**

> Sistem distribuit pentru un lanț de cafenele (10+ locații): aplicație mobilă pentru
> clienți, dashboard pentru personal și proprietar, API backend, agenți AI pentru
> fidelizare și operațiuni. Documentul de față descrie arhitectura, stack-ul
> tehnologic, deciziile de proiectare și modul de funcționare al agenților AI.
> Servește ca bază pentru lucrarea de licență.

---

## Cuprins

1. [Rezumat](#1-rezumat)
2. [Context și motivație](#2-context-și-motivație)
3. [Arhitectura sistemului](#3-arhitectura-sistemului)
4. [Stack tehnologic](#4-stack-tehnologic)
5. [Modelul de date](#5-modelul-de-date)
6. [Agenți AI](#6-agenți-ai)
7. [Autentificare și securitate](#7-autentificare-și-securitate)
8. [Plăți cu cardul (Stripe)](#8-plăți-cu-cardul-stripe)
9. [Sistemul de loyalty și rewards](#9-sistemul-de-loyalty-și-rewards)
10. [Notificări push](#10-notificări-push)
11. [CI/CD și deploy](#11-cicd-și-deploy)
12. [Testare](#12-testare)
13. [Demo seed și prezentare](#13-demo-seed-și-prezentare)
14. [Decizii de proiectare și compromisuri](#14-decizii-de-proiectare-și-compromisuri)
15. [Limitări cunoscute și direcții de dezvoltare](#15-limitări-cunoscute-și-direcții-de-dezvoltare)
16. [Anexe](#16-anexe)

---

## 1. Rezumat

Platforma combină trei aplicații client (mobil + dashboard) cu un singur backend
Python care expune un REST API și orchestrează **4 agenți AI** specializați.
Agenții comunică între ei exclusiv prin tabele PostgreSQL — niciun agent nu apelează
direct altul, ceea ce permite scalare independentă și debugging simplificat.

**Cifre cheie:**

- **Backend**: 175+ teste automatizate (pytest + SQLite), 13 routere REST, 11 modele
  SQLAlchemy, 11 migrații Alembic.
- **Mobile**: Expo SDK 54, ~25 ecrane, file-based routing prin expo-router v6.
- **Dashboard**: Next.js 14 App Router, 12 pagini, control complet pentru
  staff/owner.
- **Infrastructură**: Docker Compose + Nginx + Let's Encrypt + self-hosted runner
  GitHub Actions, deploy automat la fiecare push pe `main`.
- **AI**: 4 agenți funcționali, cost lunar estimat ~$2.86 (vs. ~$15–25 dacă toate
  ar fi LLM-based), economie ~85% prin combinație determinist + LLM.

---

## 2. Context și motivație

Lanțurile de cafenele de tip „grab and go" (ex: 5 to go, Ted's) operează cu marje
mici per produs, deci optimizarea operațională (stoc, personal, prețuri) și
retenția clienților contează enorm. Soluțiile comerciale (Square, Toast, Lightspeed)
sunt scumpe, au feature-uri irelevante pentru un model local și nu permit
personalizare AI.

**Problema**:

1. Clienții cu loialitate mare au nevoie de oferte personalizate la momente
   contextual relevante.
2. Inventarul și programul de muncă sunt calculate empiric, ducând la lipsuri sau
   supra-staffing.
3. Plata cu cardul prin POS clasic nu permite pickup ordering fluent.

**Soluție**: o platformă single-tenant deschisă, în care managerul lanțului are
control complet și AI-ul ajută la decizii operaționale și marketing.

---

## 3. Arhitectura sistemului

### 3.1 Diagrama de nivel înalt

```
┌──────────────────────┐         ┌─────────────────────────┐
│  Mobile App (Expo)   │         │  Dashboard (Next.js)    │
│  Customer-facing     │         │  Staff + Owner          │
│  - Browse, Cart      │         │  - Orders queue         │
│  - Chatbot AI        │         │  - Menu / inventar      │
│  - Payment inline    │         │  - Schedules, prețuri   │
└──────────┬───────────┘         └────────────┬────────────┘
           │ HTTPS                            │ HTTPS
           └─────────────┬────────────────────┘
                         │
                  ┌──────▼──────┐
                  │   Nginx     │  reverse proxy, SSL terminație,
                  │  (Docker)   │  rate limiting webhook Stripe
                  └──────┬──────┘
                         │
                  ┌──────▼─────────┐
                  │  FastAPI       │  Auth JWT, REST /api/v1
                  │  Backend       │  + APScheduler (cron)
                  └──┬──────┬──────┘
                     │      │
                     ▼      ▼
              ┌──────────┐ ┌────────┐
              │PostgreSQL│ │ Redis  │   (Redis instalat dar
              │   16     │ │   7    │    momentan neutilizat
              └──────────┘ └────────┘    activ — vezi §15)

   Servicii externe:
   ┌─────────────┐  ┌──────────────┐  ┌─────────────┐
   │ Stripe      │  │ OpenAI       │  │ Expo Push   │
   │ PaymentInt. │  │ gpt-4o-mini  │  │ FCM/APNs    │
   └─────────────┘  └──────────────┘  └─────────────┘
```

### 3.2 Principii de design

- **Stateless backend**: orice container backend e interschimbabil. Toate sesiunile
  sunt JWT (HS256), nu există server-side session store.
- **Async end-to-end**: SQLAlchemy 2.0 + asyncpg + FastAPI async — un singur
  worker poate servi sute de cereri simultan pentru I/O-bound work.
- **Agent communication prin DB, nu RPC**: agenții AI nu se apelează între ei,
  doar scriu/citesc tabele dedicate. Asta înseamnă că un agent poate fi rulat,
  oprit sau înlocuit fără să afecteze ceilalți. Trace-ul de execuție rămâne în
  schema relațională, ușor de inspectat.
- **Determinist înainte de LLM**: oriunde un algoritm clasic poate produce rezultatul,
  el rulează primul. LLM-ul intervine doar pentru limbaj natural sau cazuri edge.

### 3.3 Structura monorepo

```
coffee-app/
├── backend/                      FastAPI + Python 3.12
│   ├── app/
│   │   ├── agents/               4 agenți AI
│   │   ├── api/v1/               13 routere REST
│   │   ├── core/                 config + security
│   │   ├── db/                   session async, base SQLAlchemy
│   │   ├── models/               11 modele SQLAlchemy
│   │   ├── schemas/              Pydantic v2
│   │   ├── services/             business logic
│   │   └── scripts/              seed, seed_demo
│   ├── alembic/                  11 migrații
│   └── tests/                    pytest + aiosqlite
├── mobile/                       Expo SDK 54
│   ├── app/                      ecrane (file-based routing)
│   ├── components/               UI reusable
│   └── lib/                      context-uri, hooks, API client
├── dashboard/                    Next.js 14 App Router
│   ├── app/
│   ├── components/
│   └── lib/
├── infrastructure/
│   ├── nginx/                    nginx.prod.conf
│   └── certbot/                  init-letsencrypt.sh
├── docker-compose.yml            local dev
├── docker-compose.prod.yml       producție
└── .github/workflows/            test.yml + deploy.yml
```

---

## 4. Stack tehnologic

### 4.1 Backend (Python 3.12)

| Componentă | Tehnologie | Justificare |
|---|---|---|
| Web framework | **FastAPI** 0.115+ | OpenAPI automat, dependency injection, async native |
| ORM | **SQLAlchemy 2.0** (Mapped[] / async) | Tipizare statică, async-first |
| Driver DB | **asyncpg** | Cel mai rapid driver PostgreSQL pentru Python |
| Migrații | **Alembic** | Standardul de facto; suport raw SQL pentru cazuri exotice |
| Validare | **Pydantic v2** + pydantic-settings | Validare runtime + parse env var |
| Autentificare | **python-jose** (JWT HS256) + **passlib[bcrypt]** | bcrypt cost 12; bcrypt==4.0.1 pinned (incompatibilitate cu passlib pe versiunile noi) |
| Scheduler | **APScheduler** (AsyncIOScheduler) | Cron in-process pentru run_daily_churn_scan (07:00) și run_daily_forecast (22:00) |
| AI orchestration | **LangChain 0.3** + **langchain-openai** | Tool-calling agent pentru chatbot, fără over-engineering |
| LLM | **OpenAI gpt-4o-mini** | Cost-effective ($0.15/1M input tokens) |
| Plăți | **Stripe SDK 9.x** | PaymentIntent + webhook |
| HTTP intern | **httpx** | Async, folosit în teste și pentru Expo Push |
| Logging | logging standard + structlog (planificat) | — |

**Pattern arhitectural**: clasic în straturi.

```
Router (FastAPI) → Service (business logic) → Model (SQLAlchemy)
                         ↓
                    Schema (Pydantic) pentru I/O
```

Router-ele nu accesează direct modelele — toată logica trece prin servicii. Asta
face testarea curată: serviciile pot fi exercitate izolat.

### 4.2 Mobile (TypeScript / React Native)

| Componentă | Tehnologie | Versiune |
|---|---|---|
| Framework | **Expo** managed workflow | SDK 54 |
| Limbaj | **TypeScript** | 5.7 |
| UI | **React Native** | 0.81 |
| React | — | 19.1 |
| Routing | **expo-router** v6 (file-based) | — |
| HTTP | **axios** + interceptor pentru Bearer token | — |
| Storage securizat | **expo-secure-store** (Keychain iOS / Keystore Android) | — |
| Plăți | **@stripe/stripe-react-native** PaymentSheet | — |
| Notificări push | **expo-notifications** + Expo Push Service | — |
| Locație GPS | **expo-location** | — |
| Hărți | **react-native-maps** | — |
| Haptics | **expo-haptics** | — |

**Pattern**: un Provider per concern (auth, cart, toast, theme, location). Toate
expun hook-uri custom (`useAuth`, `useCart`, etc.). Funcțiile expuse sunt
memoizate cu `useCallback` și obiectul de context cu `useMemo` pentru a evita
re-render loops (issue real întâlnit și corectat — vezi §14).

### 4.3 Dashboard (TypeScript / Next.js)

| Componentă | Tehnologie | Versiune |
|---|---|---|
| Framework | **Next.js** App Router | 14.2 |
| Limbaj | **TypeScript** | 5.7 |
| Styling | **Tailwind CSS** v4 (`@theme` block, no config file) | — |
| Font | Inter (next/font/google) | — |
| HTTP | **axios** + interceptor Bearer | — |

Designul folosește o paletă custom „coffee" definită în `globals.css` cu tokens
`coffee-50` → `coffee-900`. UI 100% în limba română.

### 4.4 Infrastructură

| Componentă | Tehnologie |
|---|---|
| Container orchestration | **Docker Compose** (1 file dev, 1 file prod) |
| Reverse proxy | **Nginx** alpine, SSL termination |
| Certificate SSL | **Let's Encrypt** prin **certbot** cu auto-renewal (12h check) |
| Volumes | `pgdata`, `certbot-webroot`, `certbot-certs` (named volumes) |
| Sistem operare | Ubuntu (server-ul de producție) |
| CI/CD | **GitHub Actions** — workflow `test.yml` pe runner github-hosted, `deploy.yml` pe self-hosted runner pe server |
| Domain | radu194.go.ro |

**Particularitate Nginx**: folosește `resolver 127.0.0.11` (Docker embedded DNS)
cu variable-based `proxy_pass` astfel încât nginx pornește chiar dacă upstream-ul
nu e încă healthy. Asta evită un crash loop la deploy.

---

## 5. Modelul de date

11 tabele PostgreSQL, 4 enum types, ~25 FK-uri, ~15 indici.

### 5.1 Diagrama relațională (simplificată)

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
     └─*─── staff_availability + generated_shifts (1:N, doar staff)

┌──────────────────┐    ┌──────────────────┐
│ demand_forecasts │    │ promotion_rules  │
│ (location×prod×  │    │  Happy hour      │
│  date×hour)      │    │  Auto-suggested  │
└──────────────────┘    └──────────────────┘
```

### 5.2 Tabele de business

| Tabel | Rol | Cheie primară |
|---|---|---|
| `users` | Conturi (customer / staff / owner) | UUID |
| `locations` | Cafenelele, cu GPS + opening_hours JSON | UUID |
| `products` | Catalog (coffee / tea / pastry / smoothie) | UUID |
| `orders` | Comenzi cu status enum + payment_status | UUID |
| `order_items` | Liniile dintr-o comandă | UUID |

### 5.3 Tabele de loyalty / AI

| Tabel | Rol | Scris de |
|---|---|---|
| `customer_profiles` | Profil comportamental: produse preferate, ore preferate, churn risk, segment label | CustomerIntelligenceAgent |
| `sent_offers` | Istoric oferte AI personalizate (welcome_back, loyalty_reward, happy_hour, upsell) | CustomerIntelligenceAgent |
| `demand_forecasts` | Predicții cantitate per locație × produs × dată × oră | DemandForecastAgent |
| `promotion_rules` | Reguli Happy Hour / promoții, cu `auto_suggested=true` pentru sugestiile AI | Owner / DemandForecastAgent |
| `rewards` | Catalog rewards (single product / bundle) cu cost în puncte | seed |
| `reward_redemptions` | Răscumpărări cu cod unic (12 chars) și status (pending/applied/expired/cancelled) | RewardService |
| `staff_availability` | Disponibilitatea staff-ului pe săptămână | Self-reported staff |
| `generated_shifts` | Programul generat săptămânal | ScheduleAgent |

### 5.4 Convenții

- **UUID peste tot** ca cheie primară — evită leak de ordine de inserție, facilitează
  generare client-side dacă e nevoie.
- **`created_at` / `updated_at` cu timezone-aware DateTime** (PostgreSQL `TIMESTAMPTZ`).
- **Enums via SQLAlchemy `Enum`** + raw SQL `DO $$ ... END $$` în migrații pentru
  idempotență (vezi §14 — bug real cu `postgresql.ENUM` și `create_type=False`).
- **Soft delete pe products** (`is_available=false`); hard delete pe restul.

---

## 6. Agenți AI

Patru agenți funcționali. Comunicarea inter-agent se face exclusiv prin tabele
PostgreSQL — nu există RPC între agenți.

### 6.1 Diagrama fluxului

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
                       sent_offers ──► Expo Push Service ──► telefonul clientului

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
(generated_     (heatmap demand)    (happy hour sugg.)
 shifts)
```

### 6.2 Agent 1 — ChatbotAgent (Barista AI)

**Fișier**: `backend/app/agents/chatbot_agent.py`
**Endpoint**: `POST /api/v1/chat/`
**Model**: gpt-4o-mini, ~2 400 tokens/turn
**Trigger**: fiecare mesaj utilizator

**Arhitectură**:

LangChain tool-calling agent cu maxim 5 iterații per mesaj. Memorie conversațională
in-memory (dict global, TTL 1h) — survive procesul, se pierde la restart container.

**Tool-uri disponibile LLM-ului** (definite ca closures cu `db` și `user_id`
capturate):

| Tool | Descriere |
|---|---|
| `get_menu(category?)` | Listează produse disponibile, opțional filtrate |
| `get_order_history()` | Ultimele 10 comenzi (pentru recomandări) |
| `get_locations()` | Locații active pentru pickup |
| `suggest_nearest_location(lat, lng)` | Haversine distance |
| `place_order(location_id, items_json)` | Creează comandă; populează un `payment_state` dict shared cu chat() când Stripe e necesar |
| `get_customer_profile()` | Summary din customer_profiles (segment, produse preferate) |

**Plata în chat (inline)**: când `OrderService.create_order` întoarce un
`client_secret` (Stripe charge necesar), agentul îl propagă către mobil prin
`ChatResponse.payment_required = { order_id, client_secret, amount }`. Mobile-ul
lansează automat `Stripe PaymentSheet` în conversație, fără să iasă din ecran.

**Fallback**: dacă `OPENAI_API_KEY` lipsește, agentul returnează un mesaj static
RO „contactați personalul" în loc să crape.

### 6.3 Agent 2 — CustomerIntelligenceAgent

**Fișier**: `backend/app/agents/customer_intelligence.py`
**Triggere**:
1. Sincron, după fiecare comandă COMPLETED (prin `agent_orchestrator.on_order_completed`)
2. Cron 07:00 zilnic (scan churn)
3. La fiecare request `GET /rewards/featured` (cache 6h)

**Trei pipeline-uri**:

#### Pipeline 1 — Calcul profil (0 tokens, deterministic)

Agregă istoricul de comenzi în Python (SQLite-compatible pentru teste):

- `total_orders`, `total_spent`, `avg_order_value`
- `favorite_product_ids[]` (top 5 după cantitate totală)
- `favorite_category` (cel mai comandat tip)
- `preferred_hour_start/end` (top 2 ore din histogram)
- `preferred_days[]` (zilele cu >20% din volumul maxim)
- `visit_frequency_days` (interval mediu între comenzi)
- `last_order_date`

Upsert în `customer_profiles` (cheie unică pe `user_id`).

#### Pipeline 2 — Scor churn (0 tokens, regulă deterministă)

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

Liniaritate de la `threshold` la `2 × threshold` → 0.0 la 1.0.

#### Pipeline 3 — Generare oferte (~580 tokens/ofertă cu LLM, fallback determinist)

Cron 07:00: scanează `customer_profiles WHERE churn_risk_score > 0.3`. Pentru
fiecare client la risc:
1. Verifică `sent_offers` — dacă a primit ofertă în ultimele 7 zile, skip
2. Apelează `gpt-4o-mini` cu profilul + cere un mesaj RO personalizat cu discount
3. Salvează în `sent_offers` și trimite push notification prin Expo Push API
4. **Fallback**: dacă nu există API key, generează un template RO din cod

**Segment label generat** (exemple reale):
- `Latte devotee, dimineți, luni–vineri`
- `Cold Brew lover, după-amiaza, weekend`
- `Cappuccino devotee, oricând, oricând`

#### Featured rewards (personalizare magazin de puncte)

Pe ecranul Rewards din mobile, agentul rerankuiește catalogul: 2 produse evidențiate
care match cu profilul clientului. Cache 6h per user_id, TTL refresh la fiecare
comandă completată.

### 6.4 Agent 3 — DemandForecastAgent

**Fișier**: `backend/app/agents/demand_forecast_agent.py`
**Trigger**: cron 22:00 zilnic; manual via `POST /api/v1/forecasts/refresh`
**Model**: **NICIUN LLM** — 100% deterministic, 0 tokens, 0 cost

**Algoritm**:

1. Pentru fiecare locație activă, încarcă comenzile COMPLETED din ultimele 30 zile
2. Grupează pe `(day_of_week, hour_of_day, product_id)`
3. Calculează `predicted_quantity = mean(observed_quantities_in_slot)`
4. `confidence = min(1.0, n_observations / 10)` — confidence saturează după 10
   observații
5. Upsert (location, product, target_date, hour) pentru următoarele 7 zile

**Outputs derivate** (toate consumate de dashboard owner):

| Endpoint | Calcul | Folosit în |
|---|---|---|
| `GET /forecasts/demand` | Heatmap raw `{hour: predicted_quantity}` | Pagina `/inventar` |
| `GET /forecasts/happy-hour` | Ore < 60% din media zilei → sugestie -15% | Pagina `/preturi` |
| `compute_peak_hours()` (internal) | Ore >= percentila 70 | ScheduleAgent (peak awareness) |

Algoritm voit simplu — pe 30 de zile de date sezonalitatea săptămânală e prinsă
natural prin grupare pe `day_of_week`. Nu am folosit ARIMA/Prophet pentru că:
1. Datele sunt prea puține pentru modele sofisticate
2. Determinismul facilitează debugging și reproductibilitate
3. Zero dependencies + zero costuri runtime

### 6.5 Agent 4 — ScheduleAgent

**Fișier**: `backend/app/agents/schedule_agent.py` + `services/schedule_service.py`
**Trigger**: `POST /api/v1/schedules/generate` (owner-initiat sau cron Joi 20:00)
**Model**: gpt-4o-mini doar ca fallback (~3 500 tokens); default 100% determinist

**Algoritm determinist (rulează primul)**:

1. Încarcă `staff_availability` pentru săptămâna țintă
2. Pentru fiecare staff, intersectează disponibilitatea cu `opening_hours` ale
   locației lor primare
3. Aplică constraints **HARD**:
   - Max 8h/turn
   - Max 40h/săptămână per persoană
   - Min 8h odihnă între ture pe zile diferite
   - Fără turnuri suprapuse pe aceeași zi
4. Pentru fiecare oră a săptămânii, asignează staff folosind sort `least-hours-first`
   (fairness — cine are mai puține ore atribuite primește următorul slot)
5. Pe orele de peak (din DemandForecast >= percentile 70), încearcă să asigneze
   2 staff în loc de 1
6. Cross-location staff (de la altă locație) folosiți doar dacă nu există acoperire

**Output**: `generated_shifts` (user × locație × săptămână × zi × interval).

**LLM fallback**: rulează doar dacă determinist returnează 0 ture (edge case
extrem). LLM primește un prompt structurat cu constraints; răspunsul JSON e
validat server-side înainte de persistare.

### 6.6 Tabel cost lunar estimat

| Agent | Approach | Cost lunar |
|---|---|---|
| ChatbotAgent | LLM gpt-4o-mini | ~$2.70 |
| CustomerIntelligence (profile + churn) | Deterministic | $0.00 |
| CustomerIntelligence (offer text) | LLM gpt-4o-mini | ~$0.15 |
| DemandForecastAgent | Deterministic | $0.00 |
| ScheduleAgent | Deterministic primary | ~$0.01 |
| **Total** | | **~$2.86/lună** |

Versiunea „all-LLM" ar fi costat ~$15–25/lună. **Reducere: ~85%.**

---

## 7. Autentificare și securitate

### 7.1 Flux JWT

```
Mobile/Dashboard ──POST /users/login (email+password)──► FastAPI
                                                            │
                                                            ▼
                                              bcrypt verify (cost 12)
                                                            │
                                                            ▼
                              ◄────── JWT HS256 (sub=user_id, no expiry) ──┘
                              │
Stored în Keychain (mobile) / localStorage (dashboard)
                              │
                              ▼
            Toate cererile ulterioare: Authorization: Bearer <token>
```

JWT-ul conține doar `sub` (user_id). Rolul (`customer`/`staff`/`owner`) se
re-citește din DB la fiecare request via dependency `CurrentUser`. Permite revocare
imediată dacă schimbi rolul în DB.

### 7.2 Hashing parole

- `passlib[bcrypt]` cu **bcrypt==4.0.1** pinned. Versiuni mai noi de bcrypt sunt
  incompatibile cu passlib (warning + crash în unele scenarii).
- Cost 12 (default).
- Parola e nicăieri stocată în plain text, nici în logs.

### 7.3 Verificare permisiuni

Pattern: `if current_user.role != "owner": raise HTTPException(403)`. Verificarea
e per-endpoint, explicită. Nu există un middleware global de autorizare —
preferință pentru explicit peste implicit.

### 7.4 Sandbox webhook Stripe

Webhook-ul `/payments/webhook` verifică **signature header-ul** Stripe cu
`STRIPE_WEBHOOK_SECRET`. Cererile fără signature validă sunt respinse 400 înainte
ca payload-ul să fie procesat. Asta blochează un atacator care ar trimite payload
fake pentru a marca orders ca PAID.

### 7.5 Variabile de mediu

Toate secretele (Stripe keys, OpenAI key, JWT secret, DB password) sunt **doar în
env vars**. Niciodată hardcodate. În producție vin din GitHub Secrets prin
workflow-ul de deploy. Local din `.env`.

---

## 8. Plăți cu cardul (Stripe)

### 8.1 Flux PaymentIntent

```
1. Mobile: POST /orders/  cu items + location
                          │
                          ▼
2. Backend: OrderService.create_order()
   - Calculează gross din prețuri produse
   - Aplică reward redemption (dacă există)
   - Aplică credit_balance (debitat imediat)
   - amount_due = gross - reward - credit
   - Dacă amount_due > 0:
       order.status = AWAITING_PAYMENT
       Creează Stripe PaymentIntent (amount=amount_due, currency=ron)
       Salvează payment_intent_id pe order
       Returnează client_secret
   - Altfel:
       order.status = PENDING
       order.payment_status = PAID
                          │
                          ▼
3. Mobile: primește client_secret
   - Stripe PaymentSheet.initPaymentSheet({ paymentIntentClientSecret })
   - PaymentSheet.presentPaymentSheet() → user introduce card
                          │
                          ▼
4. Stripe: confirmă plata
   - Trimite webhook payment_intent.succeeded către backend
                          │
                          ▼
5. Backend: handle_succeeded_webhook
   - Verifică signature
   - Găsește order după payment_intent_id
   - order.status = PENDING (din AWAITING_PAYMENT)
   - order.payment_status = PAID
   - order.amount_paid = amount_due
   - Trimite push notification clientului
                          │
                          ▼
6. Dashboard staff vede comanda în /orders ca PENDING (nouă)
```

### 8.2 Mod de operare

- **Test mode** acum (Stripe keys `sk_test_...`). Trecerea la live mode e
  documentată în `TODO_PAYMENTS.md` (TOS/Privacy, idempotency keys, partial refunds).
- **Refund**: endpoint `POST /payments/refund/{id}` (owner) — Stripe refund +
  restaurare credit_balance dacă a fost folosit.
- **Plată în chat**: începând cu commit `b1a90c2`, chatbot-ul AI poate plasa o
  comandă și lansa PaymentSheet inline în conversație (vezi §6.2).

### 8.3 Local dev — webhook tunneling

```bash
stripe listen --forward-to localhost:8000/api/v1/payments/webhook
```

CLI-ul Stripe printează un signing secret temporar care merge în `.env` ca
`STRIPE_WEBHOOK_SECRET`. Nu se commitează niciodată.

---

## 9. Sistemul de loyalty și rewards

### 9.1 Câștigare puncte

- **+1 punct per 1 lei cheltuit** (configurabil).
- Punctele se acordă **la marcarea comenzii ca COMPLETED** (când barista o predă),
  nu la plată. Asta evită fraud prin plata + return.

### 9.2 Catalog rewards

12 reward-uri seedate, două tipuri:

- **SINGLE** — un produs gratuit (Espresso, Cappuccino, Latte, etc.) — 50–90 puncte
- **BUNDLE** — combo (ex: Combo Dimineața = Cappuccino + Croissant) — 220–480 puncte

Personalizare AI: pe ecranul Rewards din mobile, CustomerIntelligenceAgent
evidențiază 2 reward-uri care match cu profilul.

### 9.3 Flux răscumpărare

```
1. Mobile: User vede Rewards shop → tap pe un reward
   POST /rewards/{id}/redeem → primește cod unic (12 chars)
                              │
                              ▼
2. Reward redemption: status=PENDING, expires_at=now+7zile
                              │
                              ▼
3. Mobile: la checkout, user lipește codul
                              │
                              ▼
4. OrderService.create_order: validează codul
   - În range valid (nu expirat, nu folosit)
   - reward_discount = product.price (sau discount_amount)
   - gross -= reward_discount (cap la gross — nu push negativ)
   - Marchează redemption.status=APPLIED, leagă de order_id
                              │
                              ▼
5. Tutoringul punctelor se scade când redemption-ul devine APPLIED
   (nu la creare — permite cancel-ul fără penalitate)
```

### 9.4 Cancel redemption

Dacă user-ul renunță la coș, `DELETE /rewards/redemption/{id}` restaurează
punctele și marchează redemption-ul CANCELLED.

---

## 10. Notificări push

### 10.1 Înregistrare

`mobile/lib/notifications.ts`:

```typescript
registerForPushNotifications()
  → Permissions.requestAsync()
  → Notifications.getExpoPushTokenAsync()
  → PUT /users/me { push_token: "ExponentPushToken[xxx]" }
```

### 10.2 Momente de trimitere

| Eveniment | Mecanism |
|---|---|
| Comandă plasată | Notificare locală (instantanee, on-device) |
| Status → READY | Push de la backend prin Expo Push API |
| Ofertă AI de reactivare | Push 07:00 cron prin Expo Push API |

### 10.3 De ce Expo Push

Wrapper unic peste FCM (Android) + APNs (iOS). Backend-ul trimite o singură
cerere către Expo, nu trebuie să gestionezi două API-uri separate. Latency
acceptabil (~1–3 secunde).

---

## 11. CI/CD și deploy

### 11.1 GitHub Actions workflows

**`test.yml`** (rulează la fiecare push pe orice ramură):
- Setup Python 3.12
- Install requirements
- `pytest -v` cu SQLite

**`deploy.yml`** (rulează la fiecare push pe `main`):
- Runs on **self-hosted runner** (Ubuntu, ramificat din server-ul de producție)
- Generează `.env` din GitHub Secrets
- `docker compose -f docker-compose.prod.yml build`
- `docker compose run --rm backend alembic upgrade head`
- `docker compose up -d` toate serviciile
- Reload nginx
- Verify `GET /health` → 200
- `docker image prune -f` cleanup

### 11.2 SSL / Let's Encrypt

`certbot` rulează în Docker, verifică certificatul la 12h și îl reînnoiește
automat când e <30 zile valabilitate. Certificatele și webroot-ul de challenge
sunt în Docker named volumes care persistă între deploy-uri.

Inițializare one-time: `infrastructure/certbot/init-letsencrypt.sh` (rulat manual
la primul deploy).

### 11.3 Strategie zero-downtime

Nu e zero downtime adevărat — la deploy, container-ele backend/dashboard se
recreează (~10s downtime). Pentru un proiect single-tenant academic e acceptabil.
Pentru producție serioasă ar fi nevoie de blue-green sau rolling update cu un
orchestrator gen Kubernetes / Docker Swarm.

---

## 12. Testare

### 12.1 Backend (pytest)

- **175+ teste** la momentul ultimei verificări
- **SQLite (aiosqlite)** în loc de PostgreSQL → execuție rapidă (~80s pentru întreaga
  suită)
- Toate fixtures definite în `backend/tests/conftest.py`:
  - `clean_tables` (autouse): create_all + drop_all per test
  - `db_session`, `client` (httpx AsyncClient cu ASGITransport)
  - `customer_user`, `staff_user`, `owner_user` + variante `*_client` autenticate
  - `sample_product`, `sample_location`
  - `mock_stripe` (autouse): stub `PaymentService` pentru a evita network calls

### 12.2 Categorii de teste

| Fișier | Categorie |
|---|---|
| `test_users.py` | Auth (register, login, /me, roluri) + customer profile endpoint |
| `test_menu.py` | CRUD produse, filtrare categorie |
| `test_orders.py` | Plasare comandă, reward redemption, status updates |
| `test_payments.py` | Flow Stripe (PaymentIntent + webhook + refund) |
| `test_rewards.py` | Catalog + redemption |
| `test_locations.py`, `test_availability.py` | Locații + disponibilități staff |
| `test_schedule.py` | ScheduleAgent algoritm determinist |
| `test_demand_forecast.py` | DemandForecastAgent agregare |
| `test_customer_intelligence.py` | Calcul profil + churn score |
| `test_featured_rewards.py` | Personalizare rewards |
| `test_chat.py` | Chatbot endpoint + place_order tool direct |
| `test_agent_orchestrator.py` | Orchestrator (on_order_completed) |
| `test_analytics.py` | Revenue, popular items |
| `test_seed_demo.py` | Idempotență + time-anchor seed |
| `test_health.py` | Endpoint `/health` |

### 12.3 Frontend type checking

- `npx tsc --noEmit` pe mobile și dashboard la fiecare modificare
- Nu există unit teste UI (test manual + tipuri stricte)

### 12.4 Coverage gap conștient

- Nu există teste de integrare end-to-end (Cypress / Playwright pe dashboard,
  Detox pe mobile). Justificare: proiect academic, costul de menținere
  depășește beneficiul.

---

## 13. Demo seed și prezentare

`backend/app/scripts/seed_demo.py` — script idempotent care creează un
environment de prezentare:

- 5 personas cu comportament distinct: Anca (Latte devotee), Mihai (weekend warrior),
  Andrei (at-risk, demo Anti-Churn), Elena (new user), Vlad (power user cu
  redemptions). Toți cu parola `demo1234`.
- 60 zile de istoric comenzi per persona, deterministic via per-email RNG seed
- Comenzi „live" în AWAITING_PAYMENT / PENDING / PREPARING / READY pentru
  dashboard
- 3 reguli `[DEMO] %` în promotion_rules (Happy Hour, Weekend Combo, Cafea Loială)
- 3 oferte AI personalizate trimise (welcome_back pentru Andrei, etc.)
- Reward redemptions istorice pentru Vlad și Anca
- Trigger CustomerIntelligenceAgent.compute_profile pentru fiecare persona
- Trigger DemandForecastAgent.run_forecast → populează heatmap-urile
- Generated shifts deterministe pentru săptămâna curentă

**Cheia idempotenței**: timestampuri relative la `anchor = now()`. Demo recordat
peste 6 luni va arăta tot „comandă acum 2 zile", nu „comandă acum 8 luni".

**Reset & recreate strategy**: șterge users `*@demo.coffee`, promotions `[DEMO] %`,
și toate forecast-urile + shifts. Recreează totul. Re-rulabil la nesfârșit.

```bash
docker compose exec backend python -m app.scripts.seed_demo
# sau cu anchor fix pentru testare reproductibilă:
docker compose exec backend python -m app.scripts.seed_demo --anchor 2026-09-01T12:00:00Z
```

---

## 14. Decizii de proiectare și compromisuri

### 14.1 Determinist primul, LLM doar la nevoie

Această alegere e centrală în arhitectura agenților. Motive:

1. **Cost** — un LLM call gpt-4o-mini costă ~$0.0001. La 10 000 de comenzi/lună
   asta înseamnă $1. La 100 000, $10. Determinist e $0.
2. **Latency** — un LLM call e 500–2000ms. SQL e 10–50ms.
3. **Reproductibilitate** — bug-urile deterministe se reproduc 100% din timp,
   bug-urile LLM 30–70%.
4. **Debugging** — output determinist e inspectabil pas-cu-pas.

LLM intervine doar unde adaugă valoare reală: limbaj natural (chatbot, oferte
personalizate) sau cazuri edge (schedule fallback).

### 14.2 Comunicare agenți prin DB, nu RPC

Avantaje:
- Trace-ul de execuție rămâne inspectabil în SQL (`SELECT * FROM customer_profiles`)
- Agentul „consumator" nu trebuie să cunoască semnătura API a celui „producător"
- Refactor pe un agent nu sparge celălalt
- Permite înlocuirea unui agent cu un model diferit fără modificări la consumatori

Dezavantaje:
- Latency: comunicarea trece prin write + read (vs. RPC direct)
- Risc race condition dacă agenții scriu concurent același rând (mitigat prin
  unique constraints)

### 14.3 Async în tot stack-ul

Fără gevent / threading / executor — totul nativ async (FastAPI + asyncpg +
SQLAlchemy 2.0). Un singur worker uvicorn poate servi sute de cereri I/O-bound
simultan. Trade-off: orice apel sincron blocant într-un handler **blochează tot
event loop-ul**. A fost necesară atenție specială la apelurile Stripe SDK (care
e sincron) — sunt rulate în executor doar când e neapărat necesar.

### 14.4 Monorepo

Cele 3 aplicații (backend, mobile, dashboard) stau în același git repo cu un
singur Docker Compose. Avantaje:
- Refactor cross-cutting (schimbi un endpoint, refactorezi toate clienții într-un PR)
- O singură versiune deployată în orice moment
- Setup local: `docker compose up -d` și gata

Dezavantaje:
- CI-ul rulează teste pentru tot repo-ul chiar și pentru un PR mic într-o singură
  aplicație (mitigat parțial — `test.yml` rulează doar backend)

### 14.5 Bug-uri reale întâlnite și lecții

Documentate aici pentru că au valoare didactică:

#### a. Render loop pe mobile cauzat de funcții ne-memoizate în Context

`refreshUser` din `AuthContext` era declarat fără `useCallback`. Orice consumer
care îl avea în deps de `useFocusEffect` se găsea într-o buclă infinită:
`refreshUser() → setUser → re-render AuthProvider → noua referință refreshUser →
useFocusEffect deps schimbat → re-fire → ...`. Vizibil ca flicker rapid între
spinner și conținut. **Fix**: memoizez toate funcțiile din provider cu `useCallback`
și valoarea contextului cu `useMemo`. Lecție: orice funcție expusă printr-un
Context trebuie să fie stable reference.

#### b. Alembic `create_type=False` ignorat de `postgresql.ENUM`

La un retry după crash, migrația rewards eșua cu `DuplicateObjectError`. Cauza:
`postgresql.ENUM` din SQLAlchemy 2.0 ignoră flag-ul `create_type=False` în
event handler-ul `_on_table_create` când tipul e detached de MetaData (caz
universal în migrații Alembic). **Fix**: raw SQL cu `DO $$ ... IF NOT EXISTS ... END $$`
pentru creare type + `postgresql.ENUM(create_type=False)` pe coloană. Lecție: unde
SQLAlchemy te lasă cu pantalonii în vine, raw SQL e prietenul tău.

#### c. 3 tabele lipseau din migrații complet

`promotion_rules`, `customer_profiles`, `sent_offers` aveau modele SQLAlchemy
dar nu existau migrații. Testele treceau (folosesc `Base.metadata.create_all`),
producția crăpa. **Fix**: catch-up migration. Lecție: după fiecare model nou,
**imediat** `alembic revision --autogenerate`. Adăugarea unui test CI care
verifică sync-ul model↔migrație e pe lista de improvement-uri (vezi §15).

#### d. Chatbot `place_order` despacheta 2-tuple din 3-tuple

`OrderService.create_order` întoarce `(order, client_secret, reward_discount)`,
chatbot-ul îl despacheta `order, _ = ...`. ValueError-ul era prins de
`except Exception` și transformat în mesaj generic. Lecție: testează tool-urile
LangChain direct, nu doar prin mock la nivel de metodă top.

---

## 15. Limitări cunoscute și direcții de dezvoltare

### 15.1 Stripe în test mode

Lista completă în `TODO_PAYMENTS.md`. Pe scurt: ToS + Privacy URL, validare
domain Apple Pay / Google Pay, idempotency keys pentru retry-uri, partial
refunds în UI.

### 15.2 Redis instalat, neutilizat activ

Container Redis e pornit în docker-compose dar nu e folosit pentru caching
într-un mod care contează. Posibile direcții:
- Cache pentru `featured_rewards` (acum e in-memory per process, se pierde la restart)
- Rate limiting pentru chatbot (anti-abuse)
- Job queue pentru push notifications (azi e sincron în request)

### 15.3 Lipsesc unit teste UI

Recomandare pentru o iterație viitoare: Detox pe mobile + Playwright pe dashboard.

### 15.4 Algoritm de forecasting basic

DemandForecastAgent folosește media pe slot — funcționează dar nu prinde trenduri
sezoniere lungi. Upgrade natural: Prophet sau exponential smoothing când datele
ajung la 90+ zile.

### 15.5 Lipsește sync model ↔ migrații în CI

Bug-ul de la §14.5.c ar fi fost prins de un test simplu care:
1. Crează DB curat
2. Rulează `alembic upgrade head`
3. Compară schema rezultată cu `Base.metadata.tables`

Pe lista TODO.

### 15.6 Zero-downtime deploy

Vezi §11.3. Pentru producție serioasă: Kubernetes / Docker Swarm + blue-green.

### 15.7 Observability minimă

Logging text simplu. Lipsește metrics (Prometheus) și tracing (Jaeger / OTel).
Pentru un lanț de 10+ locații în producție, observability ar fi must-have.

### 15.8 Lipsește admin UI pentru toate tabelele

Owner-ul controlează prin dashboard menu, locații, staff, promotion_rules. Dar
`rewards` (catalog) și `sent_offers` se gestionează doar prin seed / cod.

---

## 16. Anexe

### 16.1 Endpoint REST complete

#### Auth & users

| Method | Path | Auth | Descriere |
|---|---|---|---|
| POST | `/api/v1/users/register` | — | Cont nou customer |
| POST | `/api/v1/users/login` | — | JWT |
| GET | `/api/v1/users/me` | Yes | Profil curent |
| PUT | `/api/v1/users/me` | Yes | Update profil (full_name, push_token) |
| GET | `/api/v1/users/me/profile` | Yes | Profil AI behavioral (CustomerProfile) |
| GET | `/api/v1/users/me/offers` | Yes | Oferte AI active, filtru optional `offer_type` |
| GET | `/api/v1/users/staff` | Owner | Listare staff |
| POST | `/api/v1/users/staff` | Owner | Cont nou staff |
| PUT | `/api/v1/users/{id}/role` | Owner | Schimbă rolul |
| PUT | `/api/v1/users/{id}/location` | Owner | Asignează locație unui staff |

#### Catalog & comenzi

| Method | Path | Auth | Descriere |
|---|---|---|---|
| GET | `/api/v1/menu/` | — | Listare produse (filtre: `?category=`, `?include_unavailable=`) |
| GET/POST/PUT/DELETE | `/api/v1/menu/[/{id}]` | Owner pe write | CRUD produse |
| GET | `/api/v1/locations/` | — | Listare locații |
| POST/PUT | `/api/v1/locations/[/{id}]` | Staff | Mutate locații |
| POST | `/api/v1/orders/` | Yes | Plasează comandă (returnează `client_secret`) |
| GET | `/api/v1/orders/` | Yes | Listare (staff vede toate, customer doar ale lui) |
| GET | `/api/v1/orders/{id}` | Yes | Detalii |
| PATCH | `/api/v1/orders/{id}/status` | Staff | Update status (declanșează push la `ready`) |

#### Plăți

| Method | Path | Auth | Descriere |
|---|---|---|---|
| POST | `/api/v1/payments/webhook` | Stripe signature | Webhook Stripe (signed) |
| POST | `/api/v1/payments/refund/{order_id}` | Owner | Refund |

#### AI & analytics

| Method | Path | Auth | Descriere |
|---|---|---|---|
| POST | `/api/v1/chat/` | Yes | Chatbot Barista AI |
| GET | `/api/v1/forecasts/demand` | Staff | Heatmap predicții |
| GET | `/api/v1/forecasts/happy-hour` | Owner | Sugestii ore happy hour |
| POST | `/api/v1/forecasts/refresh` | Owner | Re-rulează agent forecast |
| GET | `/api/v1/analytics/revenue` | Staff | Venit total per interval |
| GET | `/api/v1/analytics/popular-items` | Staff | Top produse |
| GET | `/api/v1/analytics/order-volume` | Staff | Volum + active orders |

#### Loyalty

| Method | Path | Auth | Descriere |
|---|---|---|---|
| GET | `/api/v1/rewards/` | Yes | Catalog + balanță puncte |
| GET | `/api/v1/rewards/featured` | Yes | 2 reward-uri personalizate AI |
| POST | `/api/v1/rewards/{id}/redeem` | Yes | Schimbă puncte → cod |
| DELETE | `/api/v1/rewards/redemption/{id}` | Yes | Cancel + restaurare puncte |

#### Promoții

| Method | Path | Auth | Descriere |
|---|---|---|---|
| GET/POST/PUT/DELETE | `/api/v1/promotions/[/{id}]` | Owner | CRUD reguli promoționale |

#### Schedules & availability

| Method | Path | Auth | Descriere |
|---|---|---|---|
| POST | `/api/v1/availability/` | Staff | Setează disponibilitatea săptămânală |
| GET | `/api/v1/availability/` | Staff | Propria disponibilitate |
| GET | `/api/v1/availability/all` | Owner | Toți staff-ii |
| POST | `/api/v1/schedules/generate` | Owner | Rulează ScheduleAgent |
| GET | `/api/v1/schedules/` | Staff | Schedule săptămânal |

### 16.2 Quick-start local

```bash
# 1. Clonează + .env
git clone https://github.com/radudeaconu/coffee-app
cd coffee-app
cp .env.example .env
# Editează .env (cel puțin POSTGRES_PASSWORD, SECRET_KEY)

# 2. Pornește tot
docker compose up -d

# 3. Migrații
docker compose exec backend alembic upgrade head

# 4. Seed catalog + demo
docker compose exec backend python -m app.scripts.seed
docker compose exec backend python -m app.scripts.seed_demo

# 5. Acces
# - Dashboard: http://localhost
# - API docs:  http://localhost:8000/docs
# - Mobile:    cd mobile && npm install && npx expo start --clear
```

### 16.3 Variabile de mediu critice

| Variabilă | Folosită de | Notă |
|---|---|---|
| `POSTGRES_USER` / `_PASSWORD` / `_DB` | postgres + backend | — |
| `SECRET_KEY` | backend (JWT) | Random 32+ chars |
| `OPENAI_API_KEY` | backend (chatbot + offer gen) | Opțional — fallback determinist dacă lipsește |
| `STRIPE_SECRET_KEY` / `_PUBLISHABLE_KEY` / `_WEBHOOK_SECRET` | backend + mobile | Test sau live |
| `EXPO_PUBLIC_API_URL` | mobile | ex: `https://radu194.go.ro/api/v1` |
| `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` | mobile | `pk_test_...` sau `pk_live_...` |
| `NEXT_PUBLIC_API_URL` | dashboard | ex: `https://radu194.go.ro/api/v1` |
| `ALLOWED_ORIGINS` | backend (CORS) | comma-separated |

### 16.4 Comenzi utile

```bash
# Backend tests
cd backend && pytest -v

# Backend tests fără docker
cd backend && pip install -r requirements.txt && pytest -v

# Mobile type check
cd mobile && npx tsc --noEmit

# Dashboard type check + build
cd dashboard && npx tsc --noEmit && npm run build

# Migrație nouă
docker compose exec backend alembic revision --autogenerate -m "descriere"
docker compose exec backend alembic upgrade head

# Vezi logs backend live
docker compose logs -f backend

# Re-build după schimbare requirements.txt
docker compose up -d backend --build

# Cleanup volume locale (atenție: șterge tot)
docker compose down -v
```

---

## Licență și autor

Proiect academic. Autor: Radu Deaconu. Coordonator: [a se completa]. Universitate:
[a se completa]. An: 2026.

GitHub: [github.com/radudeaconu/coffee-app](https://github.com/radudeaconu/coffee-app)
