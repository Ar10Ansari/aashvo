# Aashvo — Find your place. Find your people.

> **Pan-India verified accommodation, co-living, and flatmate discovery marketplace for university students and young working professionals.**
> Built with radical financial transparency, zero brokerage fees, lifestyle compatibility matching (Aashvo Connect), family stays with homecooked meal disclosures, digital rental trust handover checklists, and an independent NestJS + PostgreSQL 16 backend.

---

## 🏛️ Brand & Product Overview

- **Brand:** Aashvo
- **Tagline:** *Find your place. Find your people.*
- **Production Website:** [https://aashvo.vercel.app](https://aashvo.vercel.app)
- **Production API:** [https://aashvo-api.onrender.com/api/v1](https://aashvo-api.onrender.com/api/v1)
- **Founders:**
  - **Abdul Rehman Ansari** — Co-founder & Chief Technology Officer (CTO)
  - **Tushar Jaisawl** — Co-founder & Head of Marketing
- **Target Audience:** College students, interns, and young working professionals relocating across major Indian tech and educational hubs (Delhi NCR, Gurugram, Bengaluru, Mumbai, Pune, Hyderabad).
- **Core Product Pillars:**
  1. **Find Flatmates (Primary):** Connect with compatible roommates based on lifestyle compatibility (food habits, sleep routines, cleanliness, pet-friendliness) with adult age verification (18+).
  2. **Aashvo Connect Intelligence:** 7-dimension deterministic matching (budget, location, lifestyle, food, sleep, move-in date, shared interests) with personalized priority weights, data-driven "Why You Match" explanations, mutual double-opt-in consent, and match-only messaging.
  3. **Family Stays:** Private rooms inside primary homes of resident host families living on-premises full-time, with transparent meal options (Included, Optional Extra, or Self-Catering).
  4. **Entire Flats & Rooms:** Direct property owner listings with ₹0 listing fee, zero broker markups, and itemized upfront monthly costs.

---

## 🛠️ Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend SPA** | React 18, TypeScript 5.7, Vite 6, Tailwind CSS 3.4, Lucide React |
| **Backend API** | NestJS 11 (Modular Monolith), Express, Node.js 22 LTS, TypeScript 5.7 |
| **Database & ORM** | PostgreSQL 16 (Hosted on Supabase Mumbai `ap-south-1`), Prisma ORM v6.19 |
| **Authentication** | Google Identity Services (GIS), Asymmetric RS256 JWT, Argon2id, Refresh Token Rotation |
| **Storage & Media** | Unified Storage Abstraction: Cloudflare R2 (Public assets) & AWS S3 Mumbai (Encrypted KYC vault) |
| **Hosting & CI/CD** | Vercel (Frontend CDN), Render (Backend Compute), GitHub Actions (API CI) |
| **Testing** | Vitest & Testing Library (frontend), Jest & Supertest (backend), Playwright (E2E), Pytest (AI service) |

---

## 📁 Repository Structure

AASHVO is structured as an **npm workspaces monorepo** with clear architectural boundaries:

```text
AASHVO Monorepo
├── src/                  # React 18 SPA Frontend (Vite 6, Tailwind CSS)
│   ├── components/       # Accessible UI components (Auth, Connect, Discovery, Rental, etc.)
│   ├── context/          # Application context & global state management
│   ├── services/         # Strongly-typed API client & feature services
│   ├── test/             # Vitest + Testing Library suites
│   ├── types/            # Frontend domain TypeScript definitions
│   └── utils/            # Formatting and calculation helpers
├── apps/
│   ├── api/              # NestJS 11 Modular Monolith REST API (/api/v1)
│   │   ├── prisma/       # Prisma schema (41 models) and SQL migrations
│   │   ├── src/          # 22 domain modules, guards, decorators, and interceptors
│   │   └── test/         # Jest unit suites + PostgreSQL integration suites
│   └── ai/               # FastAPI AI microservice (Gemini RAG, LangGraph copilot, evals)
├── packages/
│   └── contracts/        # Shared TypeScript interfaces, canonical enums & OpenAPI 3.x
├── e2e/                  # Playwright browser end-to-end specs
├── scripts/              # Release gate script
├── public/               # Static assets, robots.txt, sitemap.xml, llms.txt, favicon.svg
├── supabase/             # Immutable migration archive & disaster recovery reference
└── docs/                 # Categorized engineering specifications & runbooks
    ├── product/          # Feature specs and user journeys
    ├── architecture/     # System topology and module designs
    ├── api/              # Endpoint references and contract schemas
    ├── database/         # PostgreSQL schema and migration plans
    ├── security/         # Cryptographic review and RLS policies
    ├── development/      # Monorepo setup and dependency hygiene
    ├── deployment/       # Staging and production deployment runbooks
    └── testing/          # QA reports and accessibility reviews
```

---

## 🚀 Local Development Setup

### 1. Prerequisites
- **Node.js:** Node.js 20+ LTS or 22 LTS (Tested on `v22.x` and `v24.x`).
- **NPM:** npm 9+ (Tested on `v10.x` / `v11.x`).
- **PostgreSQL 16:** Local instance running on port 5433 or hosted PostgreSQL.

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

### 4. Database Setup & Migrations
```bash
# Validate Prisma schema
npm run api:prisma:validate

# Generate Prisma Client
npm --workspace=@aashvo/api run prisma:generate

# Apply migrations to local database
npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma
```

### 5. Running the Application
Start the frontend and backend services concurrently or in separate terminals:
```bash
# Terminal 1: Start NestJS Backend API (http://localhost:4000/api/v1)
npm run api:dev

# Terminal 2: Start React Frontend (http://localhost:5173)
npm run dev

# Terminal 3 (Optional): Start FastAPI AI Microservice (http://127.0.0.1:8001)
cd apps/ai
uv sync --extra dev
uv run uvicorn app.main:app --host 127.0.0.1 --port 8001
```

---

## 🧠 Aashvo AI Capabilities & Architecture (`apps/ai/` + `apps/api/src/modules/ai/`)

Aashvo integrates Google Gemini (`google-genai`), PostgreSQL `pgvector` Hybrid RRF retrieval, and LangGraph behind zero-trust NestJS RBAC/IDOR guardrails:

```
React 18 UI ──▶ NestJS Core API (/api/v1/ai/*) ──▶ FastAPI AI Microservice (apps/ai, /internal/v1/*)
                     │                                     ├── Google Gemini (gemini-2.5-flash & gemini-embedding-001 768d)
                     │                                     ├── LangGraph Stateful Support Copilot (HITL Gate)
                     │                                     └── Langfuse v3 (PII-Masked Traces)
                     ▼                                     ▼
                PostgreSQL 16/18 + pgvector (ai_document_chunks, ai_pending_actions, ai_telemetry_logs)
```

1. **Ask Aashvo AI (`POST /api/v1/ai/search`):** Hybrid `pgvector` HNSW cosine (`<=>`) + PostgreSQL FTS (`ts_rank_cd`) Reciprocal Rank Fusion across verified active listings and Aashvo FAQ/privacy policies, with prompt-injection fencing and masked citations.
2. **AI Listing Intelligence (`POST /api/v1/ai/listings/analyze` + `.../decision`):** Extracts structured rent, deposit, furnishing, category, amenities, and SSRF-validated photo tags into `ai_pending_actions` requiring explicit owner/moderator approval before persistence.
3. **LangGraph Support Copilot (`POST /api/v1/ai/support/tickets/:id/copilot` + `.../decision`):** Triages support tickets, retrieves policy guidance, checks read-only SLA context, drafts replies, and enforces mandatory moderator approval before any user-facing reply is dispatched.
4. **AI Evals & Observability (`GET /api/v1/ai/metrics/overview` & `apps/ai/app/evals/run_eval.py`):** Tracks token cost, latency, fallback rate, injection blocks, Recall@5, MRR, groundedness, citation coverage, and PII leak rate.

---

## 🧪 Testing & Verification Commands

Automated tests cover the frontend, the API, and the AI service:

```bash
# 1. Run Frontend Tests (Vitest)
npm test

# 2. Run Backend Tests (Jest). The *.postgres.integration suites need PostgreSQL 16
#    listening on 127.0.0.1:5433 — start it with: docker compose -f apps/api/docker-compose.yml up -d
npm run api:test

# 3. Static Type Checking (Zero Errors)
npm run typecheck
npm --workspace=@aashvo/api run typecheck

# 4. Production Bundling & Builds
npm run build
npm run api:build

# 5. OpenAPI Specification Generation
npm run api:openapi

# 6. Python AI Microservice Lint, Typecheck, Tests & Offline Eval Gate
cd apps/ai && uv run ruff check app tests && uv run mypy app && uv run pytest -v && uv run python -m app.evals.run_eval
```

---

## 📚 Documentation Index

For detailed specifications, architectural diagrams, security reviews, and operational runbooks, consult the categorized documentation in [`docs/`](./docs/README.md):

- [**Product Specifications**](./docs/product/): [`AASHVO_CONNECT_PRODUCT_SPEC.md`](./docs/product/AASHVO_CONNECT_PRODUCT_SPEC.md), [`FEATURE_EXPANSION_PRODUCT_SPEC.md`](./docs/product/FEATURE_EXPANSION_PRODUCT_SPEC.md)
- [**System Architecture**](./docs/architecture/): [`FINAL_ARCHITECTURE.md`](./docs/architecture/FINAL_ARCHITECTURE.md), [`INDEPENDENT_BACKEND_ARCHITECTURE.md`](./docs/architecture/INDEPENDENT_BACKEND_ARCHITECTURE.md)
- [**API References**](./docs/api/): [`AASHVO_CONNECT_API_REFERENCE.md`](./docs/api/AASHVO_CONNECT_API_REFERENCE.md), [`FEATURE_EXPANSION_API_REFERENCE.md`](./docs/api/FEATURE_EXPANSION_API_REFERENCE.md)
- [**Database & Migrations**](./docs/database/): [`POSTGRESQL_DATABASE_DESIGN.md`](./docs/database/POSTGRESQL_DATABASE_DESIGN.md), [`SUPABASE_MIGRATION_PLAN.md`](./docs/database/SUPABASE_MIGRATION_PLAN.md)
- [**Security & OAuth**](./docs/security/): [`AASHVO_SECURITY_RELEASE_AUDIT.md`](./docs/security/AASHVO_SECURITY_RELEASE_AUDIT.md), [`FINAL_SECURITY_REVIEW.md`](./docs/security/FINAL_SECURITY_REVIEW.md)
- [**Deployment & SEO**](./docs/deployment/): [`AASHVO_SEO_LAUNCH_CHECKLIST.md`](./docs/deployment/AASHVO_SEO_LAUNCH_CHECKLIST.md), [`STAGING_DEPLOYMENT_RUNBOOK.md`](./docs/deployment/STAGING_DEPLOYMENT_RUNBOOK.md)
- [**QA & Verification**](./docs/testing/): [`AASHVO_FINAL_QA_REPORT.md`](./docs/testing/AASHVO_FINAL_QA_REPORT.md), [`ACCESSIBILITY_REVIEW.md`](./docs/testing/ACCESSIBILITY_REVIEW.md)

---

## 🔒 Security & Privacy Commitments

AASHVO strictly adheres to OWASP Top 10 and DPDP (Digital Personal Data Protection) principles:
- **Zero Account Takeover Vulnerabilities:** Google Identity Services ID tokens are verified against Google's public JWKS certificates (RS256); pre-existing password accounts cannot be claimed without password authentication and explicit linking.
- **Credential Protection:** Passwords hashed with memory-hard **Argon2id**; sessions managed via dual-token JWTs with cryptographic refresh token rotation and family reuse detection.
- **Data Privacy Masking:** Phone numbers and precise residential addresses are masked publicly until mutual inquiry acceptance.
- **Role Isolation:** LocalStorage admin tampering is automatically demoted client-side and strictly enforced server-side via `RolesGuard` and `JwtAuthGuard`.
