<div align="center">

<img src="docs/assets/brand/founderreach-hero.svg" alt="FounderReach AI — Find the right founders. Start meaningful conversations." width="100%" />

<br />

# FounderReach AI

**Find the right founders. Start meaningful conversations.**

A local-first, test-safe startup discovery, deterministic founder-matching, and fact-grounded outreach workbench built for Indian students and early-career engineers.

<p>
  <a href="https://python.org"><img src="https://img.shields.io/badge/Python-3.11-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.11" /></a>
  <a href="https://fastapi.tiangolo.com"><img src="https://img.shields.io/badge/FastAPI-0.111+-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" /></a>
  <a href="https://react.dev"><img src="https://img.shields.io/badge/React-18-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 18" /></a>
  <a href="https://www.typescriptlang.org"><img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="https://vitejs.dev"><img src="https://img.shields.io/badge/Vite-5-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite 5" /></a>
  <a href="https://sqlite.org"><img src="https://img.shields.io/badge/SQLite-Local_DB-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" /></a>
</p>
<p>
  <a href="https://founderreach-ai.vercel.app"><img src="https://img.shields.io/badge/Live_App-founderreach--ai.vercel.app-000000?style=flat-square&logo=vercel&logoColor=white" alt="Live on Vercel" /></a>
  <a href="backend/tests"><img src="https://img.shields.io/badge/Backend_Tests-225_Passing-10B981?style=flat-square" alt="225 Tests Passing" /></a>
  <a href="frontend/"><img src="https://img.shields.io/badge/Frontend_Build-Clean_(tsc_+_vite)-6D28D9?style=flat-square" alt="Frontend Build Clean" /></a>
  <a href="#safety--security-guarantees"><img src="https://img.shields.io/badge/Delivery_Mode-Test_Send_Only-0F172A?style=flat-square" alt="Test Send Only" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" /></a>
</p>

[Why FounderReach](#-why-founderreach-ai) ·
[Reference Approach](#-reference-approach-mapped--founderreach-ai) ·
[Workspace Blueprint](#-workspace-blueprint--9-surfaces) ·
[Matching Engine](#-transparent-100-point-matching-engine) ·
[Safety Pipeline](#-safety-gated-outreach-pipeline) ·
[Quick Start](#-local-development-setup) ·
[API Reference](#-api-reference)

</div>

---

> **Ethics & Safety First:** FounderReach AI **never** requires paid APIs, **never** guesses or fabricates founder emails or LinkedIn profiles, and **never** sends unsolicited emails to external founder inboxes. Unverified founder emails stay `unknown`, every outreach draft requires human review, and test delivery routes strictly to the candidate's own email or a local sandbox address via `FakeTransport`.

---

## 💡 Why FounderReach AI?

Students and early-career builders trying to break into Indian startups face the wrong set of tools. Traditional outreach platforms assume sales workflows: paid B2B lead dumps, guessed emails, bulk cadence blasts, and generic AI templates.

Instead, thoughtful student outreach relies on four simple invariants:

1. **Structured self-context** — Parse your PDF or DOCX resume locally without sending private documents to paid APIs.
2. **Verified, source-linked research** — Explore real Indian startups and co-founders where every field links back to a public source URL.
3. **Explainable shared ground** — Know *why* you match a founder through a reproducible rubric highlighting **what you have in common**.
4. **Fact-grounded drafts & safety locks** — Write personal notes pinned strictly to saved profile facts and real startup summaries, verified inside a local test outbox before any external outreach.

---

## 🧭 Reference Approach: Mapped → FounderReach AI

Inspired by the networking loop popularized by [Mapped](https://mpped.com/) (helping candidates find relevant contacts and draft personalized outreach around shared commonalities), FounderReach AI adapts that model for **Indian startup recruiting** using open-source libraries and zero external LLM dependencies:

<p align="center">
  <img src="docs/assets/diagrams/mapped-comparison.svg" alt="Adapting Mapped workflow to FounderReach AI across four open-source stages" width="100%" />
</p>

| Workflow Dimension | Mapped (`mpped.com`) Reference | FounderReach AI (Open-Source Adaptation) | Codebase Module |
| :--- | :--- | :--- | :--- |
| **Candidate Profile** | Student academics, school, career goals | Local `pypdf` & `python-docx` extraction (sectioned + headerless education lines), per-field confidence badges, manual overrides | [`backend/app/profile/`](backend/app/profile/) |
| **Target Discovery** | Curated banker directory by firm/region | **34 curated Indian startups** & **62 normalized founders** with mandatory `source_url` & explicit `email_confidence` (`unknown` unless published) | [`backend/app/startups/`](backend/app/startups/) |
| **Commonalities** | "Finds contacts relevant to you" | Deterministic **30 / 25 / 20 / 15 / 10** score + **"What you have in common"** tags + matched projects + separated missing info | [`backend/app/matching/service.py`](backend/app/matching/service.py) |
| **Draft Generation** | Drafts based on shared ground, not AI slop | Local template grounded exclusively in saved facts (`facts_used` provenance URLs + `missing_facts` warning + `needs_manual_personalization`) | [`backend/app/matching/router.py`](backend/app/matching/router.py) |
| **Outreach Safety** | Networking & coffee-chat pipeline | Manual review gate (`reviewed=true`), `409 Conflict` blocks external/founder emails, `FakeTransport` local outbox, 9-stage audit history | [`backend/app/overview/`](backend/app/overview/) |

---

## 🖥️ Workspace Blueprint & 9 Surfaces

FounderReach AI pairs a dark-navy command sidebar with a clean light SaaS workspace and violet accents across **nine real, database-connected views** (no static mockups):

<p align="center">
  <img src="docs/assets/diagrams/ui-blueprint.svg" alt="FounderReach AI workspace UI and live telemetry blueprint" width="100%" />
</p>
<p align="center">
  <sub><em>Architectural schematic of the 9-surface workspace showing live SQLite metrics, 100-point founder match breakdown, "What you have in common" badges, and grounded draft provenance.</em></sub>
</p>

| # | Navigation Tab | Core Capabilities | Primary UI Component |
| :-: | :--- | :--- | :--- |
| **1** | **Overview** | Live DB telemetry (`total_startups`, `total_founders`, `profile_completion`, `high_match_founders`, `emails_drafted`, `emails_reviewed`, `test_sends`), 9-stage pipeline strip, test outbox preview | [`OverviewPanel.tsx`](frontend/src/features/overview/OverviewPanel.tsx) |
| **2** | **My Profile** | PDF/DOCX resume upload, confidence badges per extracted field, editable education history, experience, certifications, career interests, skills, projects | [`MyProfilePanel.tsx`](frontend/src/features/profile/MyProfilePanel.tsx) |
| **3** | **Discover Startups** | Search, sector/stage/hub/hiring filters, sort (`Name`, `City`, `Sector`, `Stage`), pagination, inline CSV import & export, manual entry requiring `source_url` | [`DiscoverStartupsPanel.tsx`](frontend/src/features/discover/DiscoverStartupsPanel.tsx) |
| **4** | **Founder Matches** | Reproducible 0–100 ranking, industry/location/stage/tier/status filters, **"What you have in common"** tags, progress bars per rubric factor, missing data callouts | [`FounderMatchesPanel.tsx`](frontend/src/features/matches/FounderMatchesPanel.tsx) |
| **5** | **Founder Profiles** | Read-first cards displaying designation, startup context, background, sourced LinkedIn link, explicit email verification badge, fit explanation, inline editing | [`FounderProfilesPanel.tsx`](frontend/src/features/founders/FounderProfilesPanel.tsx) |
| **6** | **Email Studio** | Grounded single-founder composer, `facts_used` links, `missing_facts` flags, regenerate/save-as-reviewed controls, safe test-send input (`FakeTransport` only) | [`FounderEmailStudioPanel.tsx`](frontend/src/features/studio/FounderEmailStudioPanel.tsx) |
| **7** | **Outreach Tracker** | 9-status funnel table, search & status filters, manual transition notes (`Contacted`, `Replied`, etc.), immutable `OutreachStatusEvent` history timeline & Test Outbox | [`FounderOutreachTrackerPanel.tsx`](frontend/src/features/tracker/FounderOutreachTrackerPanel.tsx) |
| **8** | **Database** | CSV template download, bulk startup CSV import/export, system audit event viewer, email suppressions, provider health diagnostics | [`DatabasePanel.tsx`](frontend/src/features/database/DatabasePanel.tsx) |
| **9** | **Settings** | Read-only Test-Only Safety Lock status, daily/hourly caps, send windows, optional AI settings (not invoked by FounderReach workflows) | [`SettingsPanel.tsx`](frontend/src/features/settings/SettingsPanel.tsx) |

---

## 🎯 Transparent 100-Point Matching Engine

No black-box scores. Every match score is deterministically computed out of **100 points**, stored with its full JSON breakdown, and accompanied by explicit `missing_information` warnings:

<p align="center">
  <img src="docs/assets/diagrams/matching-rubric.svg" alt="FounderReach AI deterministic 100-point scoring rubric and Groww example" width="100%" />
</p>

| Component | Weight | Exact Formula & Logic |
| :--- | :---: | :--- |
| **Technical Skill Overlap** | **30 pts** | `30 * min(|matched_skills|, skill_denom) / skill_denom` using alias normalization (e.g., `py` → `python`, `react.js` → `react`, `llm` → `ai`) |
| **Project Relevance** | **25 pts** | `25 * min(|matched_project_terms|, project_denom) / project_denom` across project titles, summaries, startup summary, hook, and tech stack |
| **Industry Interest** | **20 pts** | `20` on exact sector/tag match, or partial token alignment (`min(20, |token_hits| * 14)`) across preferred sectors and career interests |
| **Career Goal Alignment** | **15 pts** | `15 * min(|role_hits|, role_denom) / role_denom` comparing candidate `target_roles` with startup hiring roles |
| **Education & Experience Fit** | **10 pts** | `10 * min(|background_hits|, bg_denom) / bg_denom` matching degree, certifications, college, and experience keywords against startup focus |

- **Tiers:** `high` ($\ge 72$), `good` ($48\text{–}71$), `explore` ($< 48$).
- **Reproducibility:** Same candidate + same startup always yields the exact same breakdown; `0` overlap or missing inputs strictly score `0`.

---

## 🛡️ Safety-Gated Outreach Pipeline

Outreach state moves through **9 explicit stages**, separating automated test delivery (confined strictly to your own address) from real-world human outreach tracking:

<p align="center">
  <img src="docs/assets/diagrams/outreach-pipeline.svg" alt="FounderReach AI safety-gated 9-status outreach pipeline" width="100%" />
</p>

### Safety & Security Guarantees

| Safeguard | Enforcement Mechanism |
| :--- | :--- |
| **Zero unsolicited emails to founders** | `test_only_mode` defaults to `true`; `GmailAdapter` cannot emit live external mail from FounderReach workflows; `POST /api/startups/{id}/to-contact` returns `409 Conflict`. |
| **Own-address test-send lock** | `POST /api/matches/founder-drafts/{id}/test-send` rejects (`409`) any recipient matching a founder email or any unapproved external domain; permits only candidate `profile.email` or `.invalid` / `.test` / `.local`. |
| **Human review gate** | Drafts start with `reviewed = false`; test delivery returns `409 Conflict` until edited/confirmed via `PATCH /api/matches/founder-drafts/{id}` (`reviewed: true`). |
| **No fabricated founder contacts** | Missing founder emails stay `null` (`email_confidence = "unknown"`); inferred emails are never upgraded to verified without a primary `email_source_url`. |
| **Strict request schemas** | FastAPI Pydantic schemas enforce `ConfigDict(extra="forbid")`, rejecting unknown keys and malformed resume uploads (`415` / `413` / `422`). |
| **Auditability & zero leaked secrets** | Every create, update, seed, score, draft, test-send, and status transition logs via `emit_event()`; `.env`, `*.db`, `.venv/`, `node_modules/`, and `dist/` are excluded in [`.gitignore`](.gitignore). |

---

## 🏗️ System Architecture & Data Flows

### High-Level Architecture

```mermaid
flowchart TB
    subgraph FE["Frontend — React 18 · TypeScript · Vite"]
        UI1["My Profile (PDF/DOCX)"]
        UI2["Discover Startups (34)"]
        UI3["Founder Matches (30/25/20/15/10)"]
        UI4["Founder Profiles (62)"]
        UI5["Email Studio (facts_used)"]
        UI6["Outreach Tracker (9 States)"]
        UI7["Overview (Live SQLite)"]
    end

    subgraph BE["Backend — FastAPI · Python 3.11"]
        R1["/api/profile"]
        R2["/api/startups"]
        R3["/api/matches"]
        R4["/api/overview"]
        R5["/api/agent"]
    end

    subgraph CORE["Deterministic Services"]
        S1["Resume Parser\n(pypdf · python-docx)"]
        S2["Matching Engine\n(100-pt rubric)"]
        S3["Draft Grounder\n(facts_used provenance)"]
        S4["FakeTransport\n(test-only sandbox)"]
    end

    subgraph DB[("SQLite / SQLAlchemy + Alembic")]
        T1["student_profiles"]
        T2["startups & founders"]
        T3["founder_matches"]
        T4["founder_outreach_drafts"]
        T5["outreach_status_events"]
        T6["test_outbox_emails"]
    end

    UI1 --> R1 --> S1 --> T1
    UI2 & UI4 --> R2 --> T2
    UI3 --> R3 --> S2 --> T2 & T3
    UI5 --> R3 --> S3 --> T4
    UI6 --> R3 --> S4 --> T5 & T6
    UI7 --> R4 --> T1 & T2 & T3 & T4 & T6
```

### Key Sequence Flows & Database Schema

<details>
<summary><strong>📐 Expand Mermaid Sequence Flows &amp; 7-Table ER Diagram</strong></summary>

#### Flow 1 — Local Resume Parsing & Candidate Profile Persistence

```mermaid
sequenceDiagram
    participant U as Student User
    participant F as Frontend UI
    participant B as FastAPI (/api/profile)
    participant P as Local Parser (pypdf/docx)
    participant DB as SQLite (student_profiles)

    U->>F: Upload .pdf or .docx resume
    F->>B: POST /api/profile/resume/parse (multipart)
    B->>P: Extract text + sectioned & headerless education
    P-->>B: Structured fields + confidence (0.0–1.0)
    B-->>F: Parsed preview + per-field confidence badges
    U->>F: Review & correct fields manually
    F->>B: PUT /api/profile
    B->>DB: Save profile & recompute completeness_score
    B-->>F: Updated profile + readiness percentage
```

#### Flow 2 — Match → Fact-Grounded Draft → Review Gate → Test-Send

```mermaid
sequenceDiagram
    participant U as Student User
    participant F as React UI
    participant API as FastAPI (/api/matches)
    participant E as Draft Grounder
    participant FT as FakeTransport
    participant DB as SQLite

    U->>F: Click "Recompute Matches"
    F->>API: POST /api/matches/recompute
    API->>DB: Save score, breakdown, matching_skills/projects, missing_info
    U->>F: Click "Draft Cold Email"
    F->>API: POST /api/matches/{id}/draft ({})
    API->>E: Compose email strictly from saved facts + source_url
    API->>DB: Store draft (reviewed=false, status="drafted")
    U->>F: Edit & click "Save as Reviewed"
    F->>API: PATCH /api/matches/founder-drafts/{id} (reviewed=true)
    API->>DB: Record status="reviewed" + OutreachStatusEvent
    U->>F: Click "Test Send Only"
    F->>API: POST /api/matches/founder-drafts/{id}/test-send
    API->>FT: Deliver locally to candidate email / .test sandbox
    API->>DB: Store TestOutboxEmail + status="test_sent"
```

#### Extended Database Schema

```mermaid
erDiagram
    student_profiles ||--o{ founder_matches : "scored for"
    startups ||--o{ founders : "has"
    startups ||--o{ founder_matches : "matched against"
    founders ||--o{ founder_matches : "ranked for"
    founders ||--o{ founder_outreach_drafts : "draft target"
    student_profiles ||--o{ founder_outreach_drafts : "authored by"
    founder_matches ||--o{ founder_outreach_drafts : "produces"
    founder_matches ||--o{ outreach_status_events : "audit trail"
    founder_outreach_drafts ||--o{ test_outbox_emails : "sandbox delivery"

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
    }

    startups {
        string id PK
        string name
        string website_url
        string sector
        string stage
        string city
        string source_url
        string source_label
    }

    founders {
        string id PK
        string startup_id FK
        string full_name
        string role
        string linkedin_url
        string email
        string email_confidence
        string source_url
    }

    founder_matches {
        string id PK
        string profile_id FK
        string startup_id FK
        string founder_id FK
        int score
        string tier
        text match_breakdown JSON
        text missing_information JSON
        string status
    }

    founder_outreach_drafts {
        string id PK
        string startup_id FK
        string founder_id FK
        string recipient_email
        string subject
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
        datetime created_at
    }

    test_outbox_emails {
        string id PK
        string recipient
        string subject
        string source
        string draft_id FK
        string status
    }
```

</details>

---

## 🌐 Live Vercel Deployment

- **Hosted Application:** [https://founderreach-ai.vercel.app](https://founderreach-ai.vercel.app)
- **Live OpenAPI / Health Check:** [https://founderreach-ai.vercel.app/api/health](https://founderreach-ai.vercel.app/api/health)
- **Architecture on Vercel:** Deployed via [`vercel.json`](vercel.json) multi-service routing (`services.frontend` Vite SPA + `services.backend` FastAPI Python runtime on `/api/*`). On hosted serverless without an external `DATABASE_URL`, SQLite runs in writable `/tmp/finimatic.db` per container instance — click **1-Click Demo Workspace Setup** or **Seed Curated Startups (34)** after cold starts to explore the curated directory immediately.

---

## ⚡ Local Development Setup

### Prerequisites
- **Python 3.11+** (`py -3.11` on Windows)
- **Node.js 18+** & **npm**

### 1. Backend (FastAPI + SQLite + Alembic)

```powershell
# Windows PowerShell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item sample.env.example .env

# Generate a Fernet encryption key and place it in FERNET_KEY inside backend/.env
python -c "from cryptography.fernet import Fernet; print('FERNET_KEY=' + Fernet.generate_key().decode())"

# Start API server (safe fake transport)
$env:FINIMATIC_TRANSPORT = "fake"
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

<details>
<summary>🐧 macOS / Linux Setup Equivalent</summary>

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip && pip install -r requirements.txt
cp sample.env.example .env
python -c "from cryptography.fernet import Fernet; print('FERNET_KEY=' + Fernet.generate_key().decode())"
export FINIMATIC_TRANSPORT=fake
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

</details>

- Backend API: `http://127.0.0.1:8000`
- Interactive OpenAPI Docs: `http://127.0.0.1:8000/docs`

### 2. Frontend (React + Vite + TypeScript)

```powershell
cd frontend
npm install
Copy-Item .env.example .env   # sets VITE_API_URL=http://localhost:8000
npm run dev
```

- Dashboard UI: `http://localhost:5173`

---

## 🧪 Testing & Verification

Run the complete automated test suite and TypeScript production build locally:

```powershell
# Backend test suite (Windows PowerShell)
Set-Location backend
$env:FINIMATIC_DISABLE_SCHEDULER = "1"
$env:FINIMATIC_TRANSPORT = "fake"
$env:FINIMATIC_FAKE_AI = "1"
.\.venv\Scripts\python.exe -m pytest -q

# Frontend TypeScript check & production bundle
Set-Location ..\frontend
npm run build
```

<details>
<summary>🐧 Linux / macOS Test Commands</summary>

```bash
cd backend
FINIMATIC_DISABLE_SCHEDULER=1 FINIMATIC_TRANSPORT=fake FINIMATIC_FAKE_AI=1 python -m pytest -q
cd ../frontend && npm run build
```

</details>

**Verified Results:**
- **Backend `pytest -q`:** `225 passed` (`0` failed, `0` skipped), covering PDF/DOCX resume parsing, malformed file rejection, 34-startup seeding & normalized founders, 30/25/20/15/10 matching scores, review-before-send & external-email `409` blocks, 9-status transitions, Alembic migrations (`0001`–`0005`), and live DB overview metrics.
- **Frontend `npm run build`:** `tsc && vite build` clean with `0` errors.

---

## 📚 API Reference

<details>
<summary><strong>🔌 Click to expand all FounderReach REST Endpoints</strong></summary>

### Candidate Profile (`/api/profile`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/profile` | Retrieve saved student profile & completeness score |
| `PUT` | `/api/profile` | Persist manual edits across all profile fields (`extra="forbid"`) |
| `POST` | `/api/profile/resume/parse` | Local PDF/DOCX parsing + per-field extraction confidence (`<= 10 MB`) |
| `POST` | `/api/profile/sample` | Load sample Indian engineering student profile |

### Indian Startups & Sourced Founders (`/api/startups`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/startups` | Search, filter (`sector`, `stage`, `city`, `hiring_status`), sort, and paginate startups |
| `POST` | `/api/startups` | Add custom startup record (requires primary `source_url`) |
| `POST` | `/api/startups/seed` | Idempotently seed 34 curated Indian startups and 62 sourced founders |
| `POST` | `/api/startups/import.csv` | Bulk startup & founder CSV import with validation |
| `GET` | `/api/startups/export.csv` | Export curated directory as CSV |
| `GET` | `/api/startups/founders` | List normalized founder records with startup & match linkage |
| `POST` | `/api/startups/{id}/founders` | Create a sourced founder record (`email_confidence` required) |
| `PATCH` | `/api/startups/founders/{id}` | Edit sourced founder fields & email verification status |

### Matching, Grounded Drafts & Tracker (`/api/matches` + `/api/overview`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/matches` | List matches filterable by `tier`, `status`, `industry`, `city`, `stage` |
| `POST` | `/api/matches/recompute` | Recompute deterministic 100-point scores & explanations |
| `PATCH` | `/api/matches/{id}` | Transition status across 9 pipeline states with audit note |
| `POST` | `/api/matches/{id}/draft` | Generate grounded email draft from verified profile + startup facts |
| `GET` | `/api/matches/founder-drafts` | List saved founder outreach drafts with provenance metadata |
| `PATCH` | `/api/matches/founder-drafts/{id}` | Edit subject/body and toggle human review approval |
| `POST` | `/api/matches/founder-drafts/{id}/regenerate` | Deterministically regenerate draft from updated facts |
| `POST` | `/api/matches/founder-drafts/{id}/test-send` | Deliver reviewed draft safely via `FakeTransport` to candidate email / `.test` |
| `GET` | `/api/matches/{id}/history` | Retrieve immutable `OutreachStatusEvent` status history |
| `GET` | `/api/overview/metrics` | Live SQLite dashboard counters & 9-status pipeline aggregation |

</details>

---

## 🔍 Data Sourcing & Provenance Policy

The bundled Indian startup directory prioritizes **verifiable accuracy over volume**:

- **34 genuine Indian startups** and **62 co-founders** curated strictly from public company websites and accelerator directories (such as Y Combinator's public company profiles and official startup pages — e.g., Razorpay, Groww, Zepto, Postman, Hasura, Sarvam AI, BrowserStack, Pixxel, Agnikul Cosmos, Ather Energy, Krutrim, Juspay).
- **Zero fabricated contact data:** Where founder emails or LinkedIn URLs are not explicitly published by a primary source, email stays empty and `email_confidence` is explicitly recorded as `unknown` (choices: `publicly_published`, `independently_verified`, `inferred_unverified`, `unknown`).
- **Source attribution on every row:** Every startup and founder carries a primary `source_url` and `source_label`.

See [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md) for full methodology notes, [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for system internals, and [`docs/TESTING.md`](docs/TESTING.md) for detailed test instructions.

---

## 🗺️ Roadmap

| Priority | Focus Area | Next Steps |
| :-: | :--- | :--- |
| **P0** | Frontend Unit & E2E Tests | Add Vitest + React Testing Library specs alongside backend pytest |
| **P1** | Auth & Multi-Profile Isolation | Add session authentication for hosted multi-student deployments |
| **P1** | Scanned PDF OCR Fallback | Optional local Tesseract OCR path for image-only resumes |
| **P2** | Optional Local Open-Source LLM | Opt-in local Ollama model rewriting strictly pinned to verified `facts_used` |
| **P2** | Explicit Opt-In Live Send | Explicit user-confirmed SMTP/OAuth send mode only after explicit opt-in |

---

## 📄 Attribution & License

FounderReach AI extends the open-source **Finimatic Email Ops** project by **Ross Dmello**. The original MIT license and copyright notice are preserved verbatim in [`LICENSE`](LICENSE).

<details>
<summary><strong>Module Provenance Breakdown (Reused vs. Newly Built)</strong></summary>

- **Reused Finimatic Infrastructure:** [`backend/app/main.py`](backend/app/main.py), [`backend/app/db/session.py`](backend/app/db/session.py), [`backend/app/core/crypto.py`](backend/app/core/crypto.py), [`backend/app/send/smtp_adapter.py`](backend/app/send/smtp_adapter.py), [`backend/app/send/policy.py`](backend/app/send/policy.py), [`backend/app/audit/service.py`](backend/app/audit/service.py), [`backend/app/settings/service.py`](backend/app/settings/service.py), [`backend/app/contacts/router.py`](backend/app/contacts/router.py), and [`frontend/src/api/client.ts`](frontend/src/api/client.ts).
- **Newly Built for FounderReach AI:** [`backend/app/profile/`](backend/app/profile/), [`backend/app/startups/`](backend/app/startups/), [`backend/app/matching/`](backend/app/matching/), [`backend/app/overview/`](backend/app/overview/), migrations [`0004_*`](backend/app/db/migrations/versions/0004_founderreach_tables.py) & [`0005_*`](backend/app/db/migrations/versions/0005_founderreach_features.py), all 9 panels under [`frontend/src/features/`](frontend/src/features/), TypeScript contracts in [`frontend/src/api/types.ts`](frontend/src/api/types.ts), test suites [`test_resume_parser.py`](backend/tests/test_resume_parser.py) & [`test_milestone2_founderreach.py`](backend/tests/test_milestone2_founderreach.py), and all visual architecture assets in [`docs/assets/`](docs/assets/).

</details>

**License:** [MIT License](LICENSE) — Copyright © 2026 Srinath Doggala (`srinathdoggala-tech`, FounderReach AI) · Original base Copyright © 2026 Ross Dmello (Finimatic Email Ops)
