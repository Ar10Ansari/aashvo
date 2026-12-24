# Aashvo — Find your place. Find your people.

Aashvo is a web marketplace for shared living in India: room and flat listings, family stays, and flatmate discovery, aimed at students and young working professionals. This repository holds the React web app, the NestJS API, and a Python AI service.

- **Live site:** [https://aashvo.vercel.app](https://aashvo.vercel.app)
- **Hosted API:** `https://aashvo-api.onrender.com` (the default `VITE_API_BASE_URL` in `.env.example`)
- **Founders:**
  - **Abdul Rehman Ansari** — Co-founder & Chief Technology Officer (CTO)
  - **Tushar Jaisawl** — Co-founder & Head of Marketing

## What it does

- **Listings.** A listing is either a room or flat (`flats_rooms`) or a family stay (`family_stays`). A listing records whether meals are included, an optional extra, or not offered.
- **Flatmates.** Users create flatmate profiles. The API rejects a profile whose age is under 18.
- **Aashvo Connect.** A deterministic compatibility score over seven dimensions (budget, location, lifestyle, food, sleep, move-in date, shared interests) with weights each user can adjust. When two users like each other they become a match, and only the two participants of a match can message in it.
- **Renting workflow.** The API also has modules for inquiries, visits, saved items, tenancy agreements, inspections, reviews, disputes, support tickets and notifications.
- **AI features.** Question answering over listings and policy text, listing-draft analysis, and a support-ticket copilot. See [AI service](#ai-service).

The API's location data covers Delhi NCR, Gurugram, Noida, Bengaluru, Pune, Mumbai and Hyderabad.

## Technology stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend SPA** | React 18, TypeScript 5.7, Vite 6, Tailwind CSS 3.4, Lucide React |
| **Backend API** | NestJS 11 (Modular Monolith), Express, Node.js 22 LTS, TypeScript 5.7 |
| **Database & ORM** | PostgreSQL 16 with the `vector` (pgvector), `citext` and `pg_trgm` extensions, Prisma ORM 6 |
| **AI service** | Python 3.12+ (CI runs 3.13), FastAPI, Google Gemini through `google-genai`, pgvector retrieval, LangGraph, optional Langfuse tracing |
| **Authentication** | Google Identity Services (GIS), Asymmetric RS256 JWT, Argon2id, Refresh Token Rotation |
| **Storage & Media** | Local disk by default. With `STORAGE_PROVIDER=cloud`: Cloudflare R2 for public files and AWS S3 for private files |
| **Hosting & CI/CD** | `vercel.json` (web app), `render.yaml` (API), GitHub Actions workflows for the web app, the API and the AI service |
| **Testing** | Vitest & Testing Library (web app), Jest & Supertest (API), pytest (AI service), Playwright (`e2e/`) |

## Repository structure

The web app sits at the repository root. `apps/api` and `packages/contracts` are npm workspaces. `apps/ai` is a separate Python project.

```text
├── src/                  # React web app (Vite, Tailwind CSS)
│   ├── components/       # UI components (auth, connect, discovery, rental, ai, ...)
│   ├── context/          # App-wide React context
│   ├── services/         # API client and feature services
│   ├── test/             # Vitest tests
│   ├── types/            # TypeScript type definitions
│   └── utils/            # Helper functions
├── apps/
│   ├── api/              # NestJS REST API (/api/v1)
│   │   ├── prisma/       # Prisma schema (41 models) and SQL migrations
│   │   ├── src/          # 22 feature modules under src/modules, plus common and infrastructure code
│   │   └── test/         # Jest tests
│   └── ai/               # FastAPI AI service
│       ├── app/          # Retrieval, listing analysis, support copilot, evals
│       ├── evals/        # Evaluation dataset
│       └── tests/        # pytest tests
├── packages/
│   └── contracts/        # Shared TypeScript types, enums and the generated openapi.json
├── e2e/                  # Playwright specs
├── public/               # robots.txt, sitemap.xml, llms.txt, favicon.svg
├── supabase/             # Supabase CLI config and SQL migrations
└── docs/                 # Design notes, runbooks and audit reports
```

## Local development setup

### 1. Prerequisites
- **Node.js 22** (the version the CI workflows use) and npm.
- **PostgreSQL 16 with pgvector.** The migrations run `CREATE EXTENSION vector`. CI uses the `pgvector/pgvector:pg16` image. `apps/api/docker-compose.yml` starts PostgreSQL on `127.0.0.1:5433`, the port in the example `DATABASE_URL`, but with the plain `postgres:16-alpine` image, so point `DATABASE_URL` at a PostgreSQL that has pgvector installed.
- **Python 3.12+ and [uv](https://docs.astral.sh/uv/)**, only for the AI service.

### 2. Installation
```bash
# Clone the repository
git clone https://github.com/Ar10Ansari/aashvo.git
cd aashvo

# Install monorepo dependencies
npm install

# Build shared contracts package
npm run contracts:build
```

### 3. Environment Configuration
Copy the provided environment templates:
```bash
# Frontend configuration
cp .env.example .env.local

# Backend configuration
cp apps/api/.env.example apps/api/.env
```

Then edit the copies:

- `apps/api/.env`: replace the placeholder `JWT_SIGNING_PRIVATE_KEY` and `JWT_SIGNING_PUBLIC_KEY` with an RSA key pair (a comment in the file shows a command that generates one) and check `DATABASE_URL`. The API validates its environment at startup and stops if these are invalid.
- `.env.local`: `VITE_API_BASE_URL` points at the hosted API by default. Leave it empty to use the local API through the Vite dev proxy.

### 4. Database Setup & Migrations
```bash
# Validate Prisma schema
npm run api:prisma:validate

# Apply migrations to the local database (the command CI runs)
npm --workspace=apps/api exec prisma migrate deploy

# Generate Prisma Client
npm --workspace=apps/api run prisma:generate
```

### 5. Running the Application
Start each service in its own terminal:
```bash
# Terminal 1: NestJS API (http://localhost:4000/api/v1, health check at /api/v1/health/live)
npm run api:dev

# Terminal 2: React web app (http://localhost:5173)
npm run dev

# Terminal 3 (optional): FastAPI AI service (http://127.0.0.1:8001, health check at /health/live)
cd apps/ai
cp .env.example .env
uv sync --extra dev
uv run uvicorn app.main:app --host 127.0.0.1 --port 8001
```

To make the API call the AI service, set `AI_SERVICE_URL=http://127.0.0.1:8001` in `apps/api/.env`. Both services must use the same `AI_INTERNAL_SHARED_SECRET`; the two example files already match.

## AI service

The code is in `apps/ai/` (FastAPI) and `apps/api/src/modules/ai/` (NestJS). The web app calls the NestJS routes under `/api/v1/ai`. The NestJS API then calls the FastAPI service over HTTP with a shared-secret header:

```
React web app ──▶ NestJS API (/api/v1/ai/*) ──▶ FastAPI AI service (apps/ai, /internal/v1/*)
                       │                            ├── Google Gemini (gemini-2.5-flash, gemini-embedding-001 at 768 dimensions)
                       │                            ├── LangGraph support copilot
                       │                            └── Langfuse tracing (optional)
                       ▼                            ▼
                PostgreSQL + pgvector (ai_document_chunks, ai_pending_actions, ai_telemetry_logs)
```

1. **Search (`POST /api/v1/ai/search`).** Retrieves chunks of listings, FAQ/policy text and safety guidelines by combining pgvector cosine distance (`<=>`, HNSW index) with PostgreSQL full-text ranking (`ts_rank_cd`) through Reciprocal Rank Fusion, then asks Gemini for an answer with citations. The input is checked for prompt injection and personal data is scrubbed from the output.
2. **Listing analysis (`POST /api/v1/ai/listings/analyze`, `POST /api/v1/ai/listings/proposals/:id/decision`).** Extracts structured listing fields from free-text notes, tags photos whose URLs are on an allow-list of image hosts, and saves the result as a pending proposal in `ai_pending_actions`. A property is only updated after the listing owner, the requester or an admin approves the proposal.
3. **Support copilot (`POST /api/v1/ai/support/tickets/:id/copilot`, `POST /api/v1/ai/support/proposals/:id/decision`).** A LangGraph graph checks the ticket text, classifies it, retrieves policy chunks, looks up a response-time target from a fixed table, and drafts a reply. The draft is saved as a pending proposal. It is posted to the ticket only after an admin approves it, and the admin can edit it first. Both routes are admin-only.
4. **Metrics and evals (`GET /api/v1/ai/metrics/overview`, `apps/ai/app/evals/run_eval.py`).** The admin-only metrics route reports request count, latency, fallback rate, blocked injections and estimated cost from `ai_telemetry_logs`. The eval script runs a synthetic dataset (3 listings, 6 search cases, 2 triage cases) against an in-memory store and exits with an error unless recall@5, MRR, citation coverage, injection blocking and PII-leak rate meet fixed thresholds.

Fallbacks:

- If `AI_SERVICE_URL` is unset or the AI service does not respond, the NestJS API answers search from a PostgreSQL keyword query and uses deterministic logic for listing analysis and the support copilot.
- Without a `GEMINI_API_KEY`, the AI service makes no model calls. It uses hashed local embeddings and deterministic text.
- Without a `DATABASE_URL`, the AI service keeps its chunks in memory.

## Tests and checks

Run these from the repository root. The CI workflows run the tests, type checks, builds and the AI service checks. The API tests and the Playwright specs need a running PostgreSQL; the test setup defaults to a database named `aashvo_test` on `127.0.0.1:5433`.

```bash
# 1. Web app tests (Vitest, src/test)
npm test

# 2. API tests (Jest, apps/api/test)
npm run api:test

# 3. Static type checking
npm run typecheck
npm --workspace=apps/api run typecheck

# 4. Builds
npm run build
npm run api:build

# 5. Regenerate packages/contracts/openapi.json
npm run api:openapi

# 6. Playwright specs in e2e/ (starts the API and `vite preview`, so build first)
npm run test:e2e

# 7. AI service: lint, type check, tests and offline eval
cd apps/ai && uv run ruff check app tests && uv run mypy app && uv run pytest -v && uv run python -m app.evals.run_eval
```

## Status and limitations

- `vercel.json` configures the web app build and `render.yaml` declares the API service (`aashvo-api`). The AI service is declared only in `render.staging.yaml` (`aashvo-ai-staging`).
- The AI CI workflow sets no Gemini key, so the AI tests and the offline eval exercise the fallback paths, not live model output.
- The eval dataset is small and synthetic. Passing it is a regression check, not a measure of answer quality for real users.
- Phone OTP needs an SMS provider (MSG91 or Twilio). With the default `SMS_PROVIDER=disabled` the API returns an error for phone verification. File storage defaults to local disk.
- The files in `docs/` are development notes. Where they disagree with the code, trust the code.

## More documentation

- [`docs/README.md`](./docs/README.md): index of the design notes, runbooks and audit reports
- [`apps/api/README.md`](./apps/api/README.md): API setup
- [`apps/ai/README.md`](./apps/ai/README.md): AI service setup
