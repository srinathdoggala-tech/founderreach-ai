<div align="center">

<img src="assets/brand/founderreach-hero.svg" alt="FounderReach AI — Engineering Methodology & System Design" width="100%" />

# Methodology & System Design — FounderReach AI

**An open-source, deterministic, zero-fabrication approach to student-to-founder outreach**

*Public Open-Access Reference Document · Repo: [`srinathdoggala-tech/founderreach-ai`](https://github.com/srinathdoggala-tech/founderreach-ai) · Updated 2026-12-07*

[Approach & Mapped Adaptation](#1-approach--reference-adaptation) ·
[Data Sourcing](#2-data-sourcing--provenance) ·
[Email Ethics](#3-email-discovery--verification-policy) ·
[Matching Math](#4-matching-and-fact-grounded-personalization) ·
[Tools & AI](#5-open-source-tools--ai-policy) ·
[Architecture](#6-tech-stack--system-architecture) ·
[Costs](#7-cost-breakdown) ·
[Trade-offs](#8-honest-limitations--architectural-trade-offs) ·
[Roadmap](#9-beyond-the-product--roadmap)

</div>

---

> **Open-Access Visibility & Ethical Commitments:** This document is hosted publicly in the GitHub repository so **anyone with the link** can inspect the full system design, data provenance, mathematical scoring equations, verification metrics, and architectural trade-offs without authentication. Throughout FounderReach AI, **no paid APIs are required, no founder emails or LinkedIn URLs are fabricated, and zero real emails are ever transmitted to external founder inboxes.**

---

## Executive Summary

| Dimension | Implementation Decision | Observed Outcome / Proof |
| :--- | :--- | :--- |
| **Target Problem** | Help Indian students & early-career engineers identify relevant startup founders and write grounded, high-signal outreach | 9 connected React screens backed by FastAPI + SQLite |
| **Reference Inspiration** | Adapted [Mapped](https://mpped.com/) (`mpped.com`) from investment banking networking to Indian startup recruiting | Dedicated **"What you have in common"** badges & match explanations |
| **Candidate Parsing** | Local PDF (`pypdf`) & DOCX (`python-docx`) extraction — zero external file uploads or paid LLM parsing | Extracts 11 structured profile fields + confidence scores (`0.0–1.0`) |
| **Dataset Quality** | Manually curated directory from public company websites & Y Combinator public profiles | **34 verified Indian startups**, **62 sourced co-founders**, explicit `source_url` |
| **Email Discovery Ethics** | Zero scraping, zero guessing, explicit `email_confidence` (`unknown` unless primary-source published) | `$0` expenditure; external founder test-send blocked with HTTP `409` |
| **Matching & Drafting** | Deterministic `30 / 25 / 20 / 15 / 10` mathematical rubric + strict `facts_used` grounded templates | `100%` reproducible scores; `missing_information` displayed separately |
| **Verification** | Comprehensive backend `pytest` suite + clean TypeScript production build + live HTTP E2E script | **`225 passed`** (`0` failed), `npm run build` (`0` errors) |

---

## 1. Approach & Reference Adaptation

### 1.1 The Student Cold-Outreach Gap

Students and recent graduates applying to early-stage startups face tooling built for the wrong persona. Commercial sales engagement platforms assume B2B growth teams with paid contact databases, SMTP warm-up domains, multi-step automated drip campaigns, and generative LLM hooks. When used by a student seeking an internship or entry-level engineering role, those tools fail on three fronts:

1. **Fabricated precision:** Unverified guessed emails and generic LLM praise ("AI slop") erode credibility with technical founders.
2. **Opaque matching:** Students cannot see *why* a company is a good fit or which proof-of-work project actually strengthens their message.
3. **Uncontrolled risk:** One misconfigured bulk action can spam dozens of founders before the student has reviewed a single draft.

### 1.2 Adapting Mapped (`mpped.com`) with Open-Source Tools

Using [Mapped](https://mpped.com/) solely as a conceptual product reference (*find relevant contacts, surface what you have in common, draft personalized outreach around shared context, and track coffee chats*), FounderReach AI translates that loop to **Indian startup recruiting** while replacing commercial tooling and closed APIs with deterministic, auditable open-source components:

<p align="center">
  <img src="assets/diagrams/mapped-comparison.svg" alt="Adapting Mapped outreach workflow to FounderReach AI with open-source components" width="100%" />
</p>

### 1.3 Upstream Base & Original Implementation Attribution

FounderReach AI extends the open-source **Finimatic Email Ops** repository by **Ross Dmello**. The original MIT license and copyright attribution are preserved verbatim in [`../LICENSE`](../LICENSE). Every FounderReach capability is cleanly isolated in dedicated modules while reusing Finimatic's proven session, encryption, transport lock, policy, and audit primitives:

<details>
<summary><strong>📦 View Explicit File Provenance (Reused Base vs. Newly Implemented Modules)</strong></summary>

#### Reused Infrastructure from Finimatic (Not Original FounderReach Code)

- [`backend/app/main.py`](../backend/app/main.py) — FastAPI application root & lifespan (FounderReach routers mounted cleanly)
- [`backend/app/db/session.py`](../backend/app/db/session.py) — SQLAlchemy session dependency & SQLite lightweight migration helpers
- [`backend/app/core/crypto.py`](../backend/app/core/crypto.py) — Fernet encryption at rest for optional legacy settings
- [`backend/app/ai/gateway.py`](../backend/app/ai/gateway.py), `groq_pool.py`, `gemini_pool.py` — Optional legacy AI pools (deliberately not invoked by FounderReach scoring/drafting)
- [`backend/app/send/smtp_adapter.py`](../backend/app/send/smtp_adapter.py) & [`policy.py`](../backend/app/send/policy.py) — `FakeTransport` sandbox & `PolicyDecision` gates
- [`backend/app/audit/service.py`](../backend/app/audit/service.py) — Structured audit trail (`emit_event()`)
- [`backend/app/settings/service.py`](../backend/app/settings/service.py) & [`backend/app/contacts/router.py`](../backend/app/contacts/router.py) — Settings persistence & existing contact module

#### Newly Implemented for FounderReach AI

- [`backend/app/profile/resume_parser.py`](../backend/app/profile/resume_parser.py) & [`router.py`](../backend/app/profile/router.py) — Local PDF/DOCX extractor, headerless + sectioned education parsing, confidence scoring, profile CRUD
- [`backend/app/startups/seed_data.py`](../backend/app/startups/seed_data.py) & [`router.py`](../backend/app/startups/router.py) — Curated 34-startup directory, 62 normalized founders, CSV import/export, search, filter, sort, pagination
- [`backend/app/matching/service.py`](../backend/app/matching/service.py) & [`router.py`](../backend/app/matching/router.py) — Deterministic `30/25/20/15/10` matching engine, `facts_used` draft grounding, review gate, `FakeTransport` test-send, 9-status audit history
- [`backend/app/overview/router.py`](../backend/app/overview/router.py) — Live SQLite telemetry endpoint (`/api/overview/metrics`)
- Migrations [`0004_founderreach_tables.py`](../backend/app/db/migrations/versions/0004_founderreach_tables.py) & [`0005_founderreach_features.py`](../backend/app/db/migrations/versions/0005_founderreach_features.py)
- All 9 React UI surfaces under [`frontend/src/features/`](../frontend/src/features/) & strict TypeScript types in [`frontend/src/api/types.ts`](../frontend/src/api/types.ts)
- Test suites [`test_resume_parser.py`](../backend/tests/test_resume_parser.py), [`test_milestone1_foundation.py`](../backend/tests/test_milestone1_foundation.py), and [`test_milestone2_founderreach.py`](../backend/tests/test_milestone2_founderreach.py)

</details>

---

## 2. Data Sourcing & Provenance

### 2.1 Curated Indian Startup & Founder Directory

Rather than scraping thousands of noisy rows, the database enforces **quality over quantity** with a curated catalog of **34 genuine Indian startups** and **62 normalized founder records** across Bengaluru, Mumbai, Delhi NCR, Chennai, Hyderabad, and Pune.

**Strict Sourcing Rules:**

- **Zero automated scraping bypasses:** No bot challenges, login walls, or `robots.txt` restrictions were bypassed.
- **Zero fabricated entities:** Every company's name, official URL, city, stage, sector, summary, and founder identity is sourced from public company pages or public directories.
- **Primary provenance on every record:** Every `Startup` and `Founder` row requires a valid `http(s)://` `source_url` and `source_label`.

### 2.2 Public Sources Used & Sample Schema Record

- **Y Combinator Public Company Directory (`ycombinator.com/companies/<slug>`):** Razorpay, Groww, Zepto, Khatabook
- **Official Company Websites & Public Announcements:** Postman, Appsmith, Hasura, Sarvam AI, BrowserStack, Chargebee, Freshworks, Sprinto, Rocketlane, Toplyne, 100ms, Setu, Pixxel, Agnikul Cosmos, Skyroot Aerospace, Ather Energy, Krutrim, Cashfree Payments, smallcase, Darwinbox, Whatfix, Zerodha, CRED, Zoho, ToolJet, Juspay, GreyOrange, IdeaForge, SuperOps, Scrut Automation

| Field | Sample Startup (`Razorpay`) | Corresponding Founder Record (`Harshil Mathur`) |
| :--- | :--- | :--- |
| **Entity / Identity** | `Razorpay` (`Fintech`, `Series F`, `Bengaluru`) | `Harshil Mathur` (`Co-Founder & CEO`) |
| **Website / Profile URL** | `https://razorpay.com` | Linked to `startup_id` |
| **Email / Confidence** | `null` (`unknown`) | `email = null` · `email_confidence = "unknown"` |
| **Provenance** | `https://www.ycombinator.com/companies/razorpay` | `Official website + Y Combinator directory` |

**Supported Database Capabilities:** Search across company/founder/tech stack, multi-facet filtering (`sector`, `stage`, `city`, `hiring_status`), sorting (`name`, `city`, `sector`, `stage`), pagination, CSV bulk import (`POST /api/startups/import.csv`), CSV export (`GET /api/startups/export.csv`), and manual startup/founder entry.

---

## 3. Email Discovery & Verification Policy

### 3.1 Four-Tier Email Confidence Model

Every founder record enforces an explicit verification state, ensuring inferred or missing emails are never conflated with confirmed public contact details:

| Confidence Enum | Semantic Meaning | Used in Curated Dataset? | Eligible for Test-Only Conversion? |
| :--- | :--- | :---: | :---: |
| `publicly_published` | Address appears verbatim on an official startup/founder primary page with `email_source_url` | No *(0 fabricated)* | Blocked (`409` research-only lock) |
| `independently_verified` | Reserved for externally verified business addresses | No | Blocked (`409` research-only lock) |
| `inferred_unverified` | Pattern-suggested address not verified by a primary source | No | Strictly rejected |
| `unknown` | Default — no primary-source email established | **Yes (100% of records)** | Never guessed |

### 3.2 Actual Work vs. Proposed Production Workflow

**What was actually executed (`$0` spent):**

- Zero email-discovery APIs (Hunter, Apollo, Snov.io) were integrated or billed.
- Zero email verification APIs (ZeroBounce, NeverBounce) or SMTP probing sweeps were run.
- Attempting `POST /api/startups/{id}/to-contact` intentionally fails with **HTTP `409 Conflict`**, keeping research records strictly isolated from outbound send contacts.

**Proposed Future Discovery Pipeline (Designed, Intentionally Not Activated):**

1. Inspect official `website_url` `/contact`, `/team`, or `/press` pages first.
2. Check founder-controlled public profiles (e.g., LinkedIn bios, Y Combinator company pages).
3. Derive official domain only when verified against the company's canonical `website_url`.
4. Flag any pattern-suggested address strictly as `inferred_unverified` until passed through an independent MX/deliverability verifier.
5. Persist `provider`, `email_source_url`, `verification_date`, and `email_confidence` cleanly — never promoting `inferred_unverified` silently.

---

## 4. Matching and Fact-Grounded Personalization

### 4.1 Deterministic 100-Point Scoring Model

Given a candidate profile $P$ and startup $S$, FounderReach computes a deterministic score $\text{Score}(P, S) \in [0, 100]$ across five transparent factors with normalized skill aliases (e.g., `py` $\rightarrow$ `python`, `react.js` $\rightarrow$ `react`, `llm` $\rightarrow$ `ai`):

<p align="center">
  <img src="assets/diagrams/matching-rubric.svg" alt="FounderReach AI deterministic 100-point scoring rubric" width="100%" />
</p>

| Component | Weight | Mathematical Definition | Normalization & Rules |
| :--- | :---: | :--- | :--- |
| **Technical Skill Overlap** | **30** | $30 \cdot \frac{\min(\lvert M_{\text{skills}} \rvert,\ d_s)}{d_s}$ | $d_s = \min(\lvert \text{tech\_stack}(S) \rvert, 4)$; exact + alias-normalized token intersection |
| **Project Relevance** | **25** | $25 \cdot \frac{\min(\lvert M_{\text{proj}} \rvert,\ d_p)}{d_p}$ | $d_p = \min(\lvert \text{keywords}(S) \rvert, 4)$; matches project titles & summaries vs. startup stack/summary/hook |
| **Industry Interest** | **20** | $20$ (exact sector/tag hit) else $\min(20,\ 14 \cdot \lvert M_{\text{sector\_tokens}} \rvert)$ | Evaluated across both candidate `preferred_sectors` and `career_interests` |
| **Career Goal Alignment** | **15** | $15 \cdot \frac{\min(\lvert M_{\text{role}} \rvert,\ d_r)}{d_r}$ | $d_r = \min(\lvert \text{role\_tokens}(S) \rvert, 3)$; aligns student `target_roles` with startup hiring roles |
| **Education & Experience** | **10** | $10 \cdot \frac{\min(\lvert M_{\text{bg}} \rvert,\ d_b)}{d_b}$ | $d_b = \min(\lvert \text{bg\_tokens}(S) \rvert, 4)$; evaluates degree, college, certifications, and prior experience |

- **Fit Tiers:** `high` ($\ge 72$), `good` ($48\text{–}71$), `explore` ($< 48$).
- **Zero Fabrication Guarantee:** Every match returns **only** observed intersections inside `"What you have in common"` (`matching_skills`, `matching_projects`, `reasons`) while explicitly isolating gaps inside `missing_information`.

### 4.2 Zero-Hallucination Draft Grounding & Safety Pipeline

Draft generation (`_grounded_draft`) assembles emails **strictly from database facts** — never calling an external LLM and never inventing personal hooks:

- **Pinned Evidence Array (`facts_used`):** Every claim included in the draft (`Startup description`, `Company profile`, `Candidate education`, `Candidate project` or `Candidate skills`, `Career goal`) carries its exact `value` and provenance link (`source_url` or `"Candidate profile"`).
- **Missing Context Detection (`missing_facts`):** Missing founder name, missing company fact, missing proof-of-work project, or missing candidate identity triggers `needs_manual_personalization = true` with visible UI warnings.
- **Enforced Review & Sandbox Delivery:** Drafts cannot be test-sent before human approval (`reviewed = true`), external founder addresses return `409 Conflict`, and fake delivery writes only to `test_outbox_emails` via `FakeTransport`.

<p align="center">
  <img src="assets/diagrams/outreach-pipeline.svg" alt="FounderReach AI safety-gated 9-status outreach pipeline" width="100%" />
</p>

---

## 5. Open-Source Tools & AI Policy

### 5.1 Complete Open-Source Stack

| Layer | Library / Tool | License | Role in FounderReach AI |
| :--- | :--- | :--- | :--- |
| **API Server** | FastAPI `0.111+`, Uvicorn, Pydantic v2 | MIT | Request-scoped REST API & strict `extra="forbid"` validation |
| **Persistence** | SQLAlchemy `2.0+`, Alembic `1.13+`, SQLite | MIT / Public Domain | Relational ORM, reproducible schema migrations, local dev storage |
| **Resume Parsing** | `pypdf`, `python-docx`, `python-multipart` | BSD / MIT | Local binary extraction of PDF & DOCX resumes (`<= 10 MB`) |
| **Security** | `cryptography` (Fernet) | Apache 2.0 / BSD | Encryption at rest for inherited base settings |
| **Frontend UI** | React `18`, TypeScript `5`, Vite `5`, Tailwind CSS | MIT | Responsive 9-tab dark-navy/light SaaS dashboard |
| **Verification** | `pytest`, `pytest-asyncio`, Starlette `TestClient` | MIT / BSD | Automated API, parser, matching, safety, and migration tests (`225 passed`) |

### 5.2 AI Usage & Privacy Boundaries

- **Zero mandatory LLM calls:** Both matching (`30/25/20/15/10`) and grounded draft creation (`_grounded_draft`) execute 100% locally in deterministic Python.
- **No leaked keys:** Base Finimatic AI adapters (`groq_pool.py`, `gemini_pool.py`) remain inactive in FounderReach workflows; `VITE_API_URL` is the sole Vite environment variable exposed to the frontend build.

---

## 6. Tech Stack & System Architecture

<p align="center">
  <img src="assets/diagrams/ui-blueprint.svg" alt="FounderReach AI workspace architecture and telemetry schematic" width="100%" />
</p>

```mermaid
flowchart LR
    UI["React + Vite + TypeScript UI\n(9 Connected Surfaces)"] -->|"REST / JSON\nVITE_API_URL"| API["FastAPI Backend\n(/api/profile, /startups, /matches, /overview)"]
    API --> PARSE["Local Resume Parser\n(pypdf · python-docx)"]
    API --> SCORE["Deterministic Matcher\n(30 / 25 / 20 / 15 / 10)"]
    API --> DRAFT["Grounded Draft Engine\n(facts_used + missing_facts)"]
    API --> SAFE["FakeTransport Sandbox\n(Test-Send Only · 409 Locks)"]
    PARSE & SCORE & DRAFT & SAFE --> DB[("SQLite / SQLAlchemy\n7 Extended Tables + Audit Events")]
```

### Key Architectural Decisions

1. **Deterministic core over LLM orchestration:** Eliminates token cost, latency variance, and factual hallucinations while keeping every match score auditably reproducible.
2. **Request-scoped execution (no background scheduler drift):** Match scoring runs deterministically on demand (`POST /api/matches/recompute`) without background APScheduler jobs triggering unintended work.
3. **Physical separation of research vs. send targets:** `startups` and `founders` live in research-only tables isolated from legacy `contacts`, enforced at the API boundary (`409` block on `/to-contact`).
4. **Immutable status event logging:** Every transition across the 9 pipeline states writes an `OutreachStatusEvent` row (`from_status`, `to_status`, `note`, `changed_by`, `created_at`).

---

## 7. Cost Breakdown

### Operating Cost Model (Actual Assignment Spend: `$0`)

| Cost Center | FounderReach Method | Cost / 1,000 Founders | Notes |
| :--- | :--- | :---: | :--- |
| **Company & Founder Sourcing** | Public directories + official websites | **$0** | Curated manually; no commercial data subscription |
| **Email Discovery & Verification** | Disabled (marked `unknown` unless published) | **$0** | Zero Hunter/Apollo/ZeroBounce calls |
| **Profile Parsing (PDF/DOCX)** | Local `pypdf` & `python-docx` | **$0** | Runs purely in server memory |
| **Match Scoring (0–100)** | Deterministic in-process Python | **$0** | Zero LLM inference tokens |
| **Email Draft Generation** | Local fact-pinned template builder | **$0** | Zero LLM inference tokens |
| **Delivery Sandbox** | In-memory `FakeTransport` + `test_outbox_emails` | **$0** | Safe simulated delivery only |
| **Dev Hosting / Database** | Local SQLite + Vite + Uvicorn | **$0** | Free optional hosting on Render / Vercel tiers |
| **Total Software & API Cost** | | **`$0`** | Excludes optional future paid APIs or cloud scaling |

> **Transparency Note (dated 2026-12-07):** No vendor per-unit pricing is speculated here because zero paid APIs were evaluated or integrated. If opt-in LLM drafting or third-party email verification is introduced in a future phase, unit costs will scale cleanly per API volume.

---

## 8. Honest Limitations & Architectural Trade-offs

| Limitation / Trade-off | Impact in Current Build | Mitigation / Path Forward |
| :--- | :--- | :--- |
| **No automated frontend unit suite** | `0` Vitest specs exist; UI relies on strict TypeScript compilation (`npm run build`), backend tests (`225 passed`), and live HTTP verification | Add Vitest + React Testing Library specs (`P0`) |
| **Heuristic PDF/DOCX extraction** | Image-only scanned PDFs fail clearly instead of guessing; unusual multi-column resume names can mis-parse | Supports both sectioned & headerless top-of-resume lines; confidence badges + full manual edit overrides |
| **Keyword vs. semantic matching** | Synonyms beyond the alias map (e.g., complex domain metaphors) do not match semantically | Reproducible & auditable by design; optional local embedding step can be layered later |
| **Single-tenant profile store** | `student_profiles` assumes single-student local operation without user login isolation | Add session auth & per-user scoping before multi-user deployment |
| **Static curated seed (`34` startups)** | Not auto-crawled continuously | Built-in CSV import/export + manual startup/founder CRUD |
| **Test-only outbox isolation** | Cannot measure real founder inbox open/reply rates | Guarantees zero accidental founder spam during development & evaluation |

---

## 9. Beyond the Product & Roadmap

| Priority | Milestone | Scope |
| :-: | :--- | :--- |
| **P0** | Frontend Automated Tests | Add Vitest + React Testing Library coverage across all 9 panels |
| **P1** | Multi-User Auth & PostgreSQL | Enable multi-student workspace isolation via session auth & managed Postgres |
| **P1** | Local OCR Fallback | Add optional Tesseract OCR stage for scanned image-only resumes |
| **P2** | Optional Local Open-Source LLM | Allow opt-in phrasing refinement (e.g., local Ollama) strictly constrained to `facts_used` |
| **P2** | Funnel Conversion Analytics | Compute stage-to-stage conversion metrics directly from `outreach_status_events` |

---

## 10. Verification & Reproducibility Summary

All numbers and guarantees in this document reflect direct verification against the repository codebase:

- **Backend Automated Tests (`pytest -q`):** **`225 passed`** (`0` failed, `0` skipped) verifying resume PDF/DOCX parsing, curated seeding, `30/25/20/15/10` determinism, draft provenance, `409` pre-review & external-email locks, `OutreachStatusEvent` history, Alembic migrations, and live DB overview counts.
- **Frontend Production Build (`npm run build`):** **`0` errors** across `tsc` and `vite build`.
- **Live HTTP E2E Smoke Check:** Verified frontend HTTP `200`, live multipart PDF parsing, `34` startups / `62` founders, `Groww` match scoring (`84/100`), pre-review/external-email `409` rejections, `simulated_sent` sandbox delivery, manual status transition, and live `/api/overview/metrics`.

---

*End of Methodology Document · Publicly viewable at [`docs/METHODOLOGY.md`](https://github.com/srinathdoggala-tech/founderreach-ai/blob/main/docs/METHODOLOGY.md) · Licensed under [MIT](../LICENSE) (Copyright © 2026 Srinath Doggala · Original base Copyright © 2026 Ross Dmello).*
