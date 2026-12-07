# FounderReach AI

**Find the right founders. Start meaningful conversations.**

[![Python](https://img.shields.io/badge/Python-3.11-blue?logo=python&logoColor=white)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.111+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=white)](https://reactjs.org)
[![Vite](https://img.shields.io/badge/Vite-5-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![SQLite](https://img.shields.io/badge/SQLite-3-003B57?logo=sqlite&logoColor=white)](https://sqlite.org)
[![Alembic](https://img.shields.io/badge/Alembic-1.13-3C5A7A?logo=alembic&logoColor=white)](https://alembic.sqlalchemy.org)
[![MIT License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Tests: 225 passing](https://img.shields.io/badge/Tests-225%20passing-brightgreen)](backend/tests)
[![Build: Clean](https://img.shields.io/badge/Build-Clean-brightgreen)](frontend/)

---

> FounderReach AI is a **test-only, student-facing founder outreach platform** for Indian students and early-career engineers connecting with startup founders for internships and entry-level roles. It provides deterministic resume parsing, a curated Indian startup database, transparent founder matching (0–100), grounded email personalization, human-approval gates, and test-send-only delivery — all without paid APIs, fabricated founder data, or unsolicited emails to real founder inboxes.

Built by extending the open-source **Finimatic Email Ops** repository (MIT License, Copyright 2026 Ross Dmello). Original license and attribution retained.

---

## Table of Contents

- [Problem Statement](#problem-statement)
- [Solution Overview & Reference Approach](#solution-overview--reference-approach)
- [Seven Core Features](#seven-core-features)
- [System Architecture](#system-architecture)
- [Execution Flows](#execution-flows)
- [Tech Stack](#tech-stack)
- [Database Schema](#database-schema)
- [API Reference](#api-reference)
- [Safety & Security Guarantees](#safety--security-guarantees)
- [Local Development Setup](#local-development-setup)
- [Testing & Verification](#testing--verification)
- [Data Sourcing & Provenance](#data-sourcing--provenance)
- [Matching Algorithm](#matching-algorithm)
- [Roadmap](#roadmap)
- [Attribution & License](#attribution--license)

---

## Problem Statement

Early-career engineers (students and recent graduates) struggle to reach Indian startup founders for internships and entry-level roles. Existing cold-email tools are built for sales teams: they require paid lead databases, verified founder email addresses, bulk-sending infrastructure, and LLM-generated outreach. None of this fits a student who wants to:

1. Parse their own resume into a structured candidate profile
2. Browse a curated list of real Indian startups
3. See a transparent match score against each founder
4. Draft a personalized email grounded in facts
5. Test-deliver it only to themselves — never sending to a real founder inbox

FounderReach AI solves this end-to-end, with **zero paid APIs**, **no fabricated founder data**, and **no unsolicited founder emails**.

---

## Solution Overview & Reference Approach

FounderReach AI is a full-stack application (FastAPI backend + React/Vite/TypeScript frontend) inspired by the outreach workflow of [Mapped](https://mpped.com/) — adapted from investment banking networking to **Indian startup founder outreach** using 100% open-source tools and deterministic local models.

Instead of generic LLM copy or unverified scraped emails, every stage focuses on **what the student and founder actually have in common**:

```
Resume Upload → Profile Extraction → Startup & Founder Discovery → "What You Have in Common" Scoring (0–100) →
Fact-Grounded Draft Generation → Human Review Gate → Test-Send Only (own address) → Outreach Tracking
```

- **Reference Mapping (`mpped.com` → FounderReach AI):**
  - *Find relevant contacts* → Curated **34 Indian startups** and **62 normalized sourced founders** with provenance URLs and explicit email verification badges.
  - *Highlight what you have in common* → Reproducible **30 / 25 / 20 / 15 / 10** score breakdown displaying matched skills, relevant resume projects, shared sectors, and a dedicated **"What you have in common"** callout.
  - *Draft personalized outreach* → Single-founder Email Studio backed exclusively by verified facts (`facts_used` + `missing_facts`) with a mandatory review gate before safe local test delivery.

---

## Seven Core Features

| # | Feature | Purpose | Status |
|---|---------|---------|--------|
| **1** | **Resume Upload & Profile Extraction** | PDF/DOCX upload, deterministic text extraction (supporting both sectioned and headerless top-of-resume comma-separated education lines), confidence scoring, manual editing | ✅ Implemented |
| **2** | **Indian Startup Database** | 34 curated genuine Indian startups with 62 normalized founder records, `source_url` provenance, inline search/filter/pagination/sorting, CSV import & export | ✅ Implemented |
| **3** | **Founder Matching Engine** | Deterministic 0–100 score across 5 weighted components (technical skill overlap 30, project relevance 25, industry interest 20, career goal alignment 15, education/experience 10), **"What you have in common"** callout, explanations, and missing-info tracking | ✅ Implemented |
| **4** | **Founder Profiles** | Read-first founder profile cards showing designation, startup info, background/experience, sourced LinkedIn link, email confidence badge (`unknown` unless published), **"What you have in common & Fit Score"**, and inline record editing | ✅ Implemented |
| **5** | **Email Studio** | Grounded single-founder draft generation using only saved facts, editable subject/body, regeneration, `facts_used` provenance, `missing_facts` badges, manual-personalization flag, and safe test-send to own/sandbox `.test` address | ✅ Implemented |
| **6** | **Outreach Tracker** | 9-status pipeline (Discovered → Matched → Drafted → Reviewed → Test Sent → Contacted → Replied → Follow-up Required → Closed) with status filtering, audit notes, `OutreachStatusEvent` history timeline, and Test Outbox log | ✅ Implemented |
| **7** | **Overview Dashboard** | Live DB metrics: total startups, total founders, profile completion, high-match founders, emails drafted/reviewed, test sends, outreach pipeline | ✅ Implemented |

---

## System Architecture

```mermaid
flowchart TB
    subgraph UI [Frontend — React + Vite + TypeScript]
        UI1[Profile Panel]
        UI2[Discover Startups Panel]
        UI3[Founder Matches Panel]
        UI4[Founder Profiles Panel]
        UI5[Email Studio Panel]
        UI6[Outreach Tracker Panel]
        UI7[Overview Panel]
        UI8[Assistant Widget]
    end

    subgraph API [Backend — FastAPI + Python 3.11]
        API1[/api/profile — Resume parse + CRUD]
        API2[/api/startups — Startups + founders + CSV]
        API3[/api/matches — Matching + drafts + test-send + history]
        API4[/api/overview — DB-driven metrics]
        API5[/api/agent — Floating assistant]
    end

    subgraph SVC [Service Layer — Deterministic Logic]
        SVC1[Resume Parser — pypdf / python-docx]
        SVC2[Matching Engine — 30/25/20/15/10 scoring]
        SVC3[Email Studio — Grounded draft generation]
        SVC4[FakeTransport — Test-only delivery]
    end

    subgraph DB [(Database — SQLite / PostgreSQL)]
        DB1[student_profiles]
        DB2[startups]
        DB3[founders]
        DB4[founder_matches]
        DB5[founder_outreach_drafts]
        DB6[outreach_status_events]
        DB7[test_outbox_emails]
    end

    UI1 --> API1
    UI2 --> API2
    UI3 --> API3
    UI4 --> API2
    UI5 --> API3
    UI6 --> API3
    UI7 --> API4
    UI8 --> API5

    API1 --> SVC1
    API2 --> SVC2
    API3 --> SVC3
    API3 --> SVC4

    SVC1 --> DB1
    SVC2 --> DB2 & DB3 & DB4
    SVC3 --> DB5
    SVC4 --> DB7

    style UI fill:#e1f5fe,stroke:#01579b
    style API fill:#fff3e0,stroke:#e65100
    style SVC fill:#f3e5f5,stroke:#4a148c
    style DB fill:#e8f5e9,stroke:#1b5e20
```

### Component Communication

All components communicate via **REST/JSON over HTTP**. The frontend calls `VITE_API_URL` (default `http://localhost:8000`). The backend uses SQLAlchemy ORM with Alembic migrations for database access. All FounderReach logic is **request-scoped** — no background jobs, no APScheduler for matching.

---

## Execution Flows

### Flow 1: Resume → Profile

```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant B as Backend (/api/profile)
    participant R as Resume Parser
    participant DB as student_profiles

    U->>F: Upload PDF/DOCX resume
    F->>B: POST /api/profile/resume/parse
    B->>R: Extract text (pypdf / python-docx)
    R-->>B: Structured fields + confidence 0–1
    B-->>F: Return parsed fields
    U->>F: Review & edit fields
    F->>B: PUT /api/profile (manual corrections)
    B->>DB: Persist profile + sync settings
    B-->>F: Return saved profile
```

### Flow 2: Matching → Draft → Test-Send

```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant B as Backend (/api/matches)
    participant M as Matching Engine
    participant E as Email Studio
    participant T as FakeTransport
    participant DB as founder_matches / drafts

    U->>F: Browse startups & matches
    F->>B: POST /api/matches/recompute
    B->>M: Compute 30/25/20/15/10 score per startup
    M-->>B: Score, tier, reasons, missing info
    B->>DB: Store founder_matches
    B-->>F: Return ranked matches

    U->>F: Select founder → Generate draft
    F->>B: POST /api/matches/{id}/draft
    B->>E: Build email from saved facts only
    E-->>B: Subject + body + facts_used provenance
    B->>DB: Store founder_outreach_draft (status: drafted)
    B-->>F: Return draft

    U->>F: Edit & review draft
    F->>B: PATCH /api/matches/founder-drafts/{id} (reviewed: true)
    B->>DB: Update draft, pipeline → reviewed
    B-->>F: Return reviewed draft

    U->>F: Test-send (own address only)
    F->>B: POST /api/matches/founder-drafts/{id}/test-send
    B->>T: FakeTransport delivery
    T-->>B: simulated_sent + message_id
    B->>DB: Store test_outbox_email, pipeline → test_sent
    B-->>F: Return delivery confirmation

    U->>F: Track status history
    F->>B: GET /api/matches/{id}/history
    B->>DB: Return OutreachStatusEvent timeline
    B-->>F: Return status transitions
```

---

## Tech Stack

| Layer | Technology | Version | Purpose |
|-------|-----------|---------|---------|
| Backend Language | Python | 3.11 | Application logic |
| Backend Framework | FastAPI | >=0.111.0 | Web API |
| ORM / Migrations | SQLAlchemy / Alembic | 2.0.0 / 1.13.0 | Database modeling, schema versioning |
| Database | SQLite (dev) / PostgreSQL (prod) | — | Data persistence |
| Cryptography | cryptography (Fernet) | >=42.0.0 | Encryption at rest |
| Frontend | React | 18 | UI framework |
| Frontend Build Tool | Vite | 5.4.21 | Bundling, dev server |
| Frontend Styling | Tailwind CSS | — | Utility-first CSS |
| Frontend Language | TypeScript | — | Type safety |
| Testing | pytest / pytest-asyncio | >=8.0.0 / >=0.23.0 | Backend test suite |
| Package Manager | npm | — | Frontend dependency management |

---

## Database Schema

FounderReach adds seven tables to the existing Finimatic schema:

```mermaid
erDiagram
    student_profiles ||--o{ founder_matches : has
    startups ||--o{ founders : has
    startups ||--o{ founder_matches : matched
    founders ||--o{ founder_matches : matched
    founders ||--o{ founder_outreach_drafts : owns
    student_profiles ||--o{ founder_outreach_drafts : owns
    founder_matches ||--o{ founder_outreach_drafts : generates
    founder_matches ||--o{ outreach_status_events : tracks
    founder_outreach_drafts ||--o{ test_outbox_emails : produces

    student_profiles {
        string id PK
        string full_name
        string email
        string college
        string degree
        string graduation_year
        text skills JSON
        text projects JSON
        text career_interests JSON
        text extraction_confidence JSON
        datetime created_at
        datetime updated_at
    }

    startups {
        string id PK
        string name
        string website_url
        string sector
        string stage
        string city
        string hiring_status
        text tech_stack JSON
        text summary
        string founder_name
        string founder_email
        string founder_email_confidence
        string source_url
        text source_urls JSON
        string source_label
    }

    founders {
        string id PK
        string startup_id FK
        string full_name
        string role
        string background
        text experience JSON
        string linkedin_url
        string email
        string email_confidence
        string email_source_url
        string source_url
    }

    founder_matches {
        string id PK
        string profile_id FK
        string startup_id FK
        string founder_id FK
        int score
        string tier
        text reasons JSON
        text match_breakdown JSON
        text matching_skills JSON
        text matching_projects JSON
        text missing_information JSON
        string status
    }

    founder_outreach_drafts {
        string id PK
        string profile_id FK
        string startup_id FK
        string founder_id FK
        string recipient_email
        string subject
        text body
        text facts_used JSON
        boolean needs_manual_personalization
        boolean reviewed
        string status
    }

    outreach_status_events {
        string id PK
        string match_id FK
        string from_status
        string to_status
        string note
        string changed_by
        datetime created_at
    }

    test_outbox_emails {
        string id PK
        string sender
        string recipient
        string subject
        text body
        string source
        string draft_id FK
        string provider_msg_id
        string status
    }
```

---

## API Reference

### Profile
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/profile` | GET | Get candidate profile |
| `/api/profile` | PUT | Update profile (manual edit) |
| `/api/profile/resume/parse` | POST | Upload & parse PDF/DOCX resume |
| `/api/profile/sample` | POST | Load sample profile (demo) |

### Startups
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/startups` | GET | List startups (search, filter, paginate, sort) |
| `/api/startups` | POST | Create startup (manual entry, requires source_url) |
| `/api/startups/seed` | POST | Seed curated Indian startups (34 records) |
| `/api/startups/import.csv` | POST | Bulk CSV import |
| `/api/startups/export.csv` | GET | CSV export |
| `/api/startups/founders` | GET | List founders with source info |
| `/api/startups/{id}/founders` | POST | Add founder to startup |

### Matching
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/matches` | GET | List matches (filter by tier/status/industry/city/stage) |
| `/api/matches/recompute` | POST | Recompute all match scores |
| `/api/matches/{id}` | PATCH | Update match status (9-status pipeline) |
| `/api/matches/{id}/draft` | POST | Generate personalized email draft |
| `/api/matches/founder-drafts` | GET | List all drafts |
| `/api/matches/founder-drafts/{id}` | PATCH | Edit & review draft |
| `/api/matches/founder-drafts/{id}/regenerate` | POST | Regenerate draft |
| `/api/matches/founder-drafts/{id}/test-send` | POST | Test-send (own address, FakeTransport) |
| `/api/matches/{id}/history` | GET | Outreach status history |

### Overview
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/api/overview/metrics` | GET | Live DB metrics (startups, founders, matches, sends, pipeline) |

---

## Safety & Security Guarantees

| Guarantee | Implementation |
|-----------|---------------|
| **No real emails to founders** | `test_only_mode` defaults to `true`; `GmailAdapter` locked to `FakeTransport` |
| **Test-send restricted to own address** | Test-send only permits user's own profile email or `.invalid`/`.test`/`.local` addresses |
| **Real founder emails blocked** | Test-send returns 409 if recipient matches a founder's email |
| **Drafts require human review** | Test-send blocked (409) until `reviewed=true` |
| **No fabricated founder data** | All founder emails `unknown` unless publicly published on a primary source |
| **No paid APIs or keys required** | Deterministic matching and draft generation; no Groq/Gemini/LLM calls in FounderReach |
| **No secrets in Git** | `.env`, `.venv/`, `*.db`, `node_modules/`, `dist/` all gitignored |
| **Input validation** | Pydantic `extra="forbid"` schemas; PDF/DOCX only; 10 MB max; malformed files rejected |
| **Audit logging** | `emit_event()` for all profile, match, draft, and status transitions |
| **Idempotent operations** | Re-seeding skips existing records; duplicate prevention by name |

---

## Local Development Setup

### Backend (FastAPI + SQLite + Alembic)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate      # Linux/macOS
# or: .venv\Scripts\Activate.ps1   # Windows PowerShell
pip install -r requirements.txt
cp sample.env.example .env
# Add FERNET_KEY to .env:
python -c "from cryptography.fernet import Fernet; print('FERNET_KEY=' + Fernet.generate_key().decode())"
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Backend URL: `http://127.0.0.1:8000`
- Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

### Frontend (React + Vite + TypeScript)

```bash
cd frontend
npm install
cp .env.example .env
# .env contains: VITE_API_URL=http://localhost:8000
npm run dev
```

- Frontend URL: `http://localhost:5173`

### Testing & Verification

```bash
# Backend test suite (Linux/macOS)
cd backend
export FINIMATIC_DISABLE_SCHEDULER=1
export FINIMATIC_TRANSPORT=fake
export FINIMATIC_FAKE_AI=1
python -m pytest -q
```

```powershell
# Backend test suite (Windows PowerShell)
Set-Location backend
$env:FINIMATIC_DISABLE_SCHEDULER="1"
$env:FINIMATIC_TRANSPORT="fake"
$env:FINIMATIC_FAKE_AI="1"
.\.venv\Scripts\python.exe -m pytest -q
```

```bash
# Frontend production build
cd frontend
npm run build
```

**Verified results:** `225 passed` in backend `pytest` (`0` failed, `0` skipped); frontend `npm run build` (`tsc && vite build`) clean with `0` errors.

---

## Data Sourcing & Provenance

The Indian startup database contains **34 genuine Indian startups** and **62 normalized founder profiles** (quality over quantity; requirement was 30–50 startups). Every record's name, official website, HQ city, stage, sector, and founder identity comes from public company directories and official websites.

**Source policy:**
- Curated, not scraped — no website restrictions bypassed, no prohibited scraping
- Founder emails and LinkedIn URLs left empty / marked `unknown` unless explicitly published by a verified primary source
- No emails or founder profiles are fabricated
- Every record carries a `source_url` and `source_label`

**Example record (Razorpay):**
- Name: Razorpay | Website: https://razorpay.com | Sector: Fintech | Stage: Series F | City: Bengaluru
- Founders: Harshil Mathur (Co-Founder & CEO), Shashank Kumar (Co-Founder & MD)
- Source URL: https://www.ycombinator.com/companies/razorpay
- Source Label: "Official website + Y Combinator directory"
- Founder Email: empty | Confidence: `unknown`

---

## Matching Algorithm

A deterministic score out of 100 is computed as the sum of five weighted components:

| Component | Weight | Formula |
|-----------|--------|---------|
| Technical Skill Overlap | 30 pts | `30 * min(|matching_skills|, skill_denom) / skill_denom` |
| Project Relevance | 25 pts | `25 * min(|matched_project_terms|, project_denom) / project_denom` |
| Industry Interest | 20 pts | `20` on exact match, else `min(20, |token_hits| * 14)` |
| Career Goal Alignment | 15 pts | `15 * min(|role_hits|, role_denom) / role_denom` |
| Education & Experience Relevance | 10 pts | `10 * min(|background_hits|, bg_denom) / bg_denom` |

- **Total score** = sum of component scores
- **Tier:** `high` (≥72), `good` (≥48), `explore` (otherwise)
- Skills normalized via alias map (e.g., `py`→`python`, `react.js`→`react`, `llm`→`ai`)
- Scores are **reproducible** — same profile + same startup always yields same score; no LLM or randomness
- Reasons generated only from actual matched evidence; missing information tracked separately

---

## Roadmap

| Priority | Area | Improvement |
|----------|------|-------------|
| P0 | Authentication | Add session-based auth + per-profile isolation |
| P0 | Frontend tests | Add Vitest + React Testing Library (currently 0 frontend test files) |
| P1 | Resume parsing | Add OCR fallback for scanned PDFs; improve name extraction heuristic |
| P1 | Dataset freshness | Periodic refresh from public directories (Y Combinator, incubators) |
| P2 | Real email delivery | Opt-in SMTP/SendGrid with explicit user consent (currently test-only) |
| P2 | LLM personalization | Optional Groq/Gemini draft generation using existing key pools |
| P2 | Response tracking | Integrate IMAP fetcher for founder reply tracking |
| P3 | Deployment | Deploy to Render + Vercel |
| P3 | Docker | Add multi-stage Dockerfile |
| P3 | Monitoring | Structured logging + health endpoints |

---

## Attribution & License

FounderReach AI extends the open-source **Finimatic Email Ops** repository by **Ross Dmello**. The original MIT license and copyright attribution have been retained.

**Reused from Finimatic (not original FounderReach code):**
- `backend/app/main.py` — FastAPI app root and lifespan
- `backend/app/db/session.py` — Database session & configuration
- `backend/app/core/crypto.py` — Fernet encrypt/decrypt
- `backend/app/ai/gateway.py` — AIGateway (not invoked by FounderReach)
- `backend/app/send/smtp_adapter.py` — GmailAdapter, FakeTransport
- `backend/app/send/policy.py` — PolicyDecision gates
- `backend/app/audit/service.py` — `emit_event()`
- `backend/app/settings/service.py` — Settings service
- `backend/app/contacts/router.py` — Contact CRUD
- `frontend/src/App.tsx` — Frontend shell
- `frontend/src/api/client.ts` — API fetch patterns

**Implemented for FounderReach AI:**
- `backend/app/profile/` — Resume parser + profile CRUD
- `backend/app/startups/` — Startup/founder CRUD, CSV, seed data
- `backend/app/matching/` — Matching engine + drafts + test-send + history
- `backend/app/overview/` — DB-driven metrics
- `backend/app/db/migrations/versions/0004_*, 0005_*` — FounderReach tables
- `backend/tests/test_resume_parser.py`, `test_milestone1_foundation.py`, `test_milestone2_founderreach.py`
- `frontend/src/features/` — All FounderReach UI panels
- `frontend/src/api/types.ts` — FounderReach TypeScript types
- `docs/METHODOLOGY.md` — Full methodology document

---

**License:** [MIT License](LICENSE) — Copyright (c) 2026 Ross Dmello

---
