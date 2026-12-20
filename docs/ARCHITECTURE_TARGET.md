# AASHVO — Target Production Architecture

**Version:** 2.0.0  
**Updated:** December 15, 2026  
**Branch:** `feat/cto-platform-stabilization`

---

## 1. End-to-End Topology

```mermaid
flowchart TD
    Browser["User Browser (React 18.3 + Vite 6 + Three.js)<br/>Headless @tensorpass/aiconnect + Custom React 18 AI Assistant"]

    subgraph Edge["Frontend Hosting & Cloudflare Security Layer"]
        Vercel["Vercel Static SPA (aashvo.vercel.app)"]
        Turnstile["Cloudflare Turnstile<br/>(register, forgot-password, ai/search, guest support)"]
        R2["Cloudflare R2 + Image Transforms (/cdn-cgi/image)<br/>(Public Photos & Avatars when STORAGE_PROVIDER=cloud)"]
        AIGW["Cloudflare AI Gateway (Optional Base URL)<br/>(/google-ai-studio routing & analytics)"]
    end

    subgraph Core["Authoritative Application Core (Render Node: aashvo-api)"]
        Nest["NestJS 11 API (/api/v1/*)<br/>RS256 JWT + __Host- Cookie + RolesGuard + TurnstileGuard + Bounded LRU Cache"]
        MCP["NestJS Streamable HTTP MCP Endpoint (/api/v1/mcp)<br/>+ /.well-known/ai-catalog.json<br/>10 Narrow Validated Tools"]
        Jobs["Durable Outbox & Sync Worker<br/>(NotificationOutbox Email/SMS + AI Re-index Queue)"]
    end

    subgraph AI["Python AI Sidecar (Render Python: aashvo-ai)"]
        FastAPI["FastAPI Python 3.13 (/internal/v1/*)<br/>X-Internal-Service-Token + PostgreSQL Limiter"]
        LangGraph["LangGraph Support & Connect Copilots<br/>(PostgreSQL Checkpoint / HITL Ledger)"]
    end

    subgraph Data["Primary Persistence (Neon PostgreSQL 18 + pgvector)"]
        PG["37 Relational Tables (Auth, OTP, Listings, Connect, Trust, Media, Jobs)"]
        Vector["pgvector (768d HNSW) + FTS GIN + ai_pending_actions + ai_telemetry_logs"]
    end

    subgraph Providers["External Providers & Vault"]
        S3["AWS S3 ap-south-1 Private Vault<br/>(AES-256 Leases/KYC, <=300s Signed URLs)"]
        Gemini["Google Gemini (google-genai)<br/>(2.5-flash & gemini-embedding-001)"]
        SMS["SMS OTP Provider (MSG91 / Twilio / Disabled)"]
        Resend["Resend Email API"]
        Langfuse["Langfuse v3 Observability (Optional)"]
        Wallet["Visitor AI Wallet / Extension / Mobile / OpenRouter<br/>(Zero Server Inference Cost for TensorPass Sessions)"]
    end

    Browser --> Vercel
    Browser -->|"Bot Token on Public Abuse Surfaces"| Turnstile
    Browser -->|"REST HTTPS + Bearer / __Host- Cookie"| Nest
    Browser -->|"Streamable HTTP MCP (+Bearer)"| MCP
    Browser -->|"Direct BYOK / Wallet Streaming"| Wallet
    Nest --> Jobs
    Nest --> PG
    MCP --> Nest
    Nest -->|"Internal HTTPS + Shared Secret"| FastAPI
    FastAPI --> LangGraph
    FastAPI --> Vector
    FastAPI -->|"Optional Cloudflare AI Gateway Proxy"| AIGW
    AIGW --> Gemini
    FastAPI -.-> Langfuse
    Nest --> S3
    Nest --> R2
    Jobs --> Resend
    Nest --> SMS
```

---

## 2. Authoritative Trust Boundaries

1. **PostgreSQL Source of Truth:** NestJS + Prisma + Neon PostgreSQL (`DATABASE_URL` pooled runtime, `DIRECT_URL` unpooled migrations) is the single authoritative database boundary. Supabase direct client writes/reads must not silently back production flows.
2. **Storage Segregation:**
   - **Public Assets (`property-photos`, `user-avatars`):** `uploadMediaWithBackend()` presigned upload via NestJS -> `CloudStorageAdapter` -> Cloudflare R2 (`aashvo-public-assets` / `aashvo-staging-public`) when `STORAGE_PROVIDER=cloud`, or `LocalStorageAdapter` in isolated local/free-tier staging.
   - **Private Documents (`kyc-documents`, `rental-agreements`, `inspection-evidence`, `dispute-evidence`, `support-attachments`):** Server-authorized AWS S3 `ap-south-1` with `AES256` encryption and strictly `<=300s` presigned GET URLs (`IDOR`-checked on every download).
3. **Authentication & Session Boundary:**
   - Email/Password (Argon2id) + Google OAuth (`google-auth-library`) + Server-backed Phone OTP (`PhoneOtpChallenge` hashed challenge + cooldown + attempt caps).
   - RS256 15-minute access JWT + SHA-256 hashed refresh sessions in RFC 6265bis `__Host-` HTTP-only cookies with reuse-family revocation.
   - `McpToolSource` sends Bearer tokens via custom `fetch` wrapper; NestJS MCP validates the JWT server-side and **never** trusts caller-supplied `userId` or `role` tool parameters.
4. **AI & MCP Safety Boundary:**
   - Visitors connecting via **TensorPass AI Connect** run model inference on their own wallet/account while executing only allowlisted MCP tools through NestJS domain services (`PropertiesService`, `FamilyStaysService`, `ConnectService`, `SavedService`, `InquiriesService`).
   - Visitors without a wallet cleanly fall back to AASHVO's backend `POST /api/v1/ai/search` (Gemini + `pgvector` Hybrid RRF).
   - State-changing AI actions (`submit_inquiry`, listing updates, support replies) require explicit UI confirmation and/or `ai_pending_actions` HITL approval + server-side validation.
5. **Cloudflare Product Decisions:**
   - **R2:** Adopted (`CloudStorageAdapter` + CDN image transforms) once owner enables R2 on Cloudflare Dashboard.
   - **Turnstile:** Adopted on public abuse-prone operations (`register`, `forgot-password`, `ai/search`, `support/tickets/guest`).
   - **AI Gateway:** Supported optionally in `apps/ai` via `CLOUDFLARE_AI_GATEWAY_BASE_URL` / `CLOUDFLARE_AI_GATEWAY_TOKEN` without disrupting direct Gemini `google-genai` compatibility.
   - **Workers / Hyperdrive / Durable Objects:** Deferred from active migration while NestJS on Render owns DB access (`Hyperdrive` unnecessary without Edge SQL queries; no second source of truth via Durable Objects unless Connect real-time WebSockets explicitly replace 4s polling in a unified architecture).
