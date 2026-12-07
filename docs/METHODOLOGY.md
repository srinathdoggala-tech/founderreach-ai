# Methodology — FounderReach AI

**Product:** FounderReach AI  
**Date:** 2026-12-07  
**Author:** Intern, Proofr Assignment  
**Status:** Complete — Step 7 methodology document

---

## 1. Approach

### Original problem
Early-career engineers (students and recent graduates) struggle to reach Indian startup founders for internship and entry-level opportunities. Existing cold-email tools are built for sales teams: they require paid lead databases, verified founder email addresses, bulk-sending infrastructure, and LLM-generated outreach. None of this fits a student who wants to (a) parse their own resume into a structured candidate profile, (b) browse a curated list of real Indian startups, (c) see a transparent match score against each founder, (d) draft a personalized email grounded in facts, and (e) test-deliver it only to themselves without ever sending to a real founder inbox.

FounderReach AI is a test-only, student-facing outreach tool that solves this end-to-end without paid APIs, without fabricated founder data, and without sending real emails to founders.

### Existing open-source base and its license

FounderReach AI was developed by extending the public open-source **Finimatic Email Ops** repository by Ross Dmello. The original MIT license and copyright attribution have been retained. I implemented the FounderReach-specific modules; the underlying Finimatic infrastructure (database session, crypto, AI gateway, SMTP adapter, policy gates, audit service, settings service, contacts router, and frontend shell/app/api client) was reused from the original repository and is not my original work.

- **License:** MIT License (Copyright 2026 Ross Dmello). Permits use, copy, modify, merge, publish, distribute, sublicense, and sell, provided the copyright and permission notice are included. Provided "as is" without warranty.

### Original vs. my implementation

**Reused from Finimatic (not my original code):**
- `backend/app/main.py` — FastAPI app root and lifespan (FounderReach router mounts added only)
- `backend/app/db/session.py` — `get_db` dependency, `configure_database`, `init_db`
- `backend/app/core/crypto.py` — Fernet encrypt/decrypt
- `backend/app/ai/gateway.py` — `AIGateway` (available but FounderReach matching is deterministic; no LLM calls used)
- `backend/app/ai/groq_pool.py`, `groq_scheduler.py` — Groq key pool (not used by FounderReach)
- `backend/app/ai/gemini_pool.py`, `gemini_scheduler.py` — Gemini key pool (not used by FounderReach)
- `backend/app/send/smtp_adapter.py` — `GmailAdapter`, `default_transport`, `is_live_send_allowed`
- `backend/app/send/policy.py` — `PolicyDecision` gates
- `backend/app/audit/service.py` — `emit_event()`
- `backend/app/settings/service.py` — `get_value`, `set_value`, `seed_settings`
- `backend/app/contacts/router.py` — existing contact CRUD (startups deliberately not converted to contacts)
- `frontend/src/App.tsx` — shell app (FounderReach tabs added; `AssistantWidget` mounted as last child)
- `frontend/src/api/client.ts` — fetch patterns (FounderReach endpoints added)

**Implemented by me for FounderReach AI:**
- `backend/app/profile/resume_parser.py` — PDF/DOCX text extraction, deterministic parsing, confidence scoring
- `backend/app/profile/router.py` — profile CRUD, sample profile, resume parse/upload, settings sync
- `backend/app/startups/router.py` — startup/founder CRUD, CSV import/export, search/filter/pagination/sort, seed
- `backend/app/startups/seed_data.py` — 34 curated Indian startups with founder records and source URLs
- `backend/app/matching/service.py` — deterministic 30/25/20/15/10 match scoring, breakdown, reasons
- `backend/app/matching/router.py` — match list/recompute/patch, drafts, test-send, status history
- `backend/app/overview/router.py` — overview metrics from live DB counts
- `backend/app/db/migrations/versions/0004_founderreach_tables.py` — new FounderReach tables
- `backend/app/db/migrations/versions/0005_founderreach_features.py` — founders, drafts, status events
- `backend/tests/test_resume_parser.py`, `test_milestone1_foundation.py`, `test_milestone2_founderreach.py`
- `frontend/src/features/{profile,discover,matches,founders,studio,tracker,overview,database,settings,layout,floating-assistant}/` — all FounderReach UI panels
- `frontend/src/api/types.ts` — FounderReach TypeScript types
- `import_templates/founders_import_template.csv` — CSV import template

---

## 2. Data sourcing

### Indian startup database
A normalized `startups` table and a `founders` table were created. The dataset is **curated, not scraped**, and contains **34 genuine Indian startups** (quality over quantity; requirement was 30–50).

**Source policy:** Every record's name, official website, HQ city, stage, sector, and founder identity come from public company directories and official websites. Founder emails and LinkedIn URLs are intentionally left empty / marked `unknown` unless explicitly published by a verified primary source. No emails or profiles are fabricated. Website restrictions are not bypassed; no prohibited scraping is performed.

**Sources used (public, accessible):**
- Y Combinator company directory (`ycombinator.com/companies/<slug>`) — Razorpay, Groww, Zepto, Khatabook
- Official company websites — Postman, Appsmith, Hasura, Sarvam AI, BrowserStack, Chargebee, Freshworks, Sprinto, Rocketlane, Toplyne, 100ms, Setu, Pixxel, Agnikul Cosmos, Skyroot Aerospace, Ather Energy, Krutrim, Cashfree Payments, smallcase, Darwinbox, Whatfix, Zerodha, CRED, Zoho, ToolJet, Juspay, GreyOrange, IdeaForge, SuperOps, Scrut Automation

**Example record (Razorpay):**
- Name: Razorpay; Website: https://razorpay.com; Sector: Fintech; Stage: Series F; City: Bengaluru
- Founders: Harshil Mathur (Co-Founder & CEO), Shashank Kumar (Co-Founder & MD)
- Source URL: https://www.ycombinator.com/companies/razorpay; Source label: "Official website + Y Combinator directory"
- Founder email: empty; confidence: `unknown`

**Fields stored per startup:** name, website_url, sector, stage, city, hiring_status, target_roles, tech_stack, summary, hook, founder_name, founder_role, founder_email, founder_email_confidence, founder_linkedin, source, source_url, source_urls, source_label, industry_tags, contact_id.

**Fields stored per founder:** full_name, role, background, experience, linkedin_url, profile_url, email, email_confidence, email_source_url, source_url, source_urls.

**Endpoints:** `GET /api/startups` (search, filters, pagination, sort), `GET /api/startups/founders`, `POST /api/startups/import.csv`, `GET /api/startups/export.csv`, `POST /api/startups/seed`.

---

## 3. Email-finding method

### Policy
FounderReach **does not find or verify founder emails for outreach**. Founder emails are stored only when already publicly published on a primary source (official website or verified directory). Every founder email carries an explicit `email_confidence` level:
- `publicly_published` — email appears on a primary public source
- `independently_verified` — not used in current dataset (reserved for future manual verification)
- `inferred_unverified` — not used (inferred emails are never marked verified)
- `unknown` — default; no public email found

### What was actually done
- No email-finding tools (Hunter, Apollo, Snov.io, etc.) were used.
- No email verification services (ZeroBounce, NeverBounce, etc.) were used.
- No SMTP probing or guess-and-check was performed.
- Founder emails in the curated dataset are all `unknown` / empty.
- The `to-contact` conversion endpoint (`POST /api/startups/{id}/to-contact`) returns `409` unless a publicly published, verified founder email exists — which never happens in the curated dataset. This deliberately prevents unverified emails from entering the contact pool.

### Cost
**Actual assignment expenditure: $0.** No paid email-finding or verification services were used or integrated.

**Future operational costs (not incurred for this assignment):** If founder email discovery is added in a later phase, costs would depend on provider pricing and volume — for example, per-search or per-verification fees from a business-email discovery provider and an email verification provider. No provider prices are quoted here because no paid service was evaluated or used, and no per-1,000-founders cost can be honestly stated without selecting a provider.

### Future founder-email discovery and verification workflow (proposed, not implemented)

If founder outreach is ever enabled beyond test-only mode, the following workflow would be used. None of these steps were performed for this assignment:

1. **Check official startup contact pages** — visit each startup's official website (already stored as `website_url`) and look for a contact, press, or team page listing founder email addresses.
2. **Check public founder profiles** — review publicly listed founder profiles (e.g. LinkedIn, company about pages, Y Combinator directory) for any email the founder has chosen to publish.
3. **Identify the company's official email domain** — derive the domain from the startup's `website_url` (e.g. `razorpay.com`).
4. **Use a business-email discovery provider (optional)** — if no email is published, a paid discovery service could suggest likely founder addresses based on the domain and founder name. These would be treated as *inferred*, never verified.
5. **Verify discovered addresses independently** — run any discovered address through an email verification provider before considering it deliverable.
6. **Store provider, source, verification date, and confidence** — record which provider discovered the address, which source page it was found on, the verification date, and an explicit confidence level (`publicly_published`, `independently_verified`, `inferred_unverified`, or `unknown`).
7. **Never mark inferred addresses as verified** — an address suggested by a discovery tool but not confirmed by a verification provider remains `inferred_unverified` and cannot be used for live sending.


---

## 4. Matching and personalisation

### Matching algorithm (mathematical)

Input: candidate `StudentProfile` (skills, projects, education_history, experience, college, degree, target_roles, career_interests, preferred_sectors) and `Startup` (tech_stack, summary, hook, sector, industry_tags, target_roles).

A deterministic score out of 100 is computed as the sum of five components:

| Component | Weight | Formula |
|-----------|--------|---------|
| Technical skill overlap | 30 | `30 * min(|matching_skills|, skill_denom) / skill_denom`, where `skill_denom = min(|startup_stack|, 4)`. Skills normalized via alias map (e.g. `py`→`python`, `react.js`→`react`, `llm`→`ai`). |
| Project relevance | 25 | `25 * min(|matched_project_terms|, project_denom) / project_denom`, where `project_denom = min(|startup_keywords|, 4)`. Keywords from startup summary/hook/sector/tags/roles. |
| Industry interest | 20 | `20` if exact sector/tag match with candidate preferred_sectors/career_interests; else `min(20, |token_hits| * 14)`; else `0`. |
| Career goal alignment | 15 | `15 * min(|role_hits|, role_denom) / role_denom`, where `role_denom = min(|startup_target_role_tokens|, 3)`. |
| Education & experience relevance | 10 | `10 * min(|background_hits|, bg_denom) / bg_denom`, where `bg_denom = min(|startup_background_tokens|, 4)`. |

`total_score = sum(component scores)`. Tier: `high` if ≥72, `good` if ≥48, else `explore`.

Reasons are generated only from actual matched evidence (matched skills, matched projects, industry hits, role hits, background hits). Missing information is tracked separately (e.g. "candidate skills", "startup industry").

Scores are reproducible: same profile + same startup always yields same score. No LLM or randomness is involved.

**Stored per match:** score, tier, reasons, recommended_angle, match_breakdown (JSON), matching_skills, matching_projects, missing_information, status.

### Email personalisation (avoiding fabrication)

Draft generation (`_grounded_draft`) uses **only** facts persisted in the database:
- Candidate: full_name, degree, college, skills (first 5), first project title/summary, target role.
- Startup: name, summary, sector, source_url.
- Founder: full_name (for greeting only).

Each fact used is recorded in `facts_used` with a label, value, and source_url (either "Candidate profile" or the startup's public source_url). The email body is assembled from these facts only. No LLM is invoked for draft generation (deterministic template).

If insufficient information exists (missing founder name, missing company fact, missing project/skills, missing candidate name), `needs_manual_personalization` is set to `true` and the draft explicitly indicates manual personalization is required. The UI displays which facts were used and which are missing.

**No automatic sending, no bulk sending, no real founder emails.** Test delivery uses an in-memory `FakeTransport` to the user's own profile email or a `.invalid`/`.test`/`.local` address. Real founder emails are rejected for test delivery.

---

## 5. Tools and AI used

### Tools
| Tool | Purpose | Cost |
|------|---------|------|
| Python 3.11 | Backend language | Free |
| FastAPI | Web framework | Free (MIT) |
| SQLAlchemy 2.0 + Alembic | ORM + migrations | Free (MIT) |
| SQLite (dev) / PostgreSQL (prod) | Database | Free / varies by host |
| pypdf, python-docx | Resume text extraction | Free (MIT) |
| cryptography (Fernet) | Encryption at rest | Free (BSD) |
| pytest, pytest-asyncio | Testing | Free (MIT) |
| npm, Vite, React, TypeScript, Tailwind CSS | Frontend | Free (MIT) |

### AI
**No paid AI APIs are used.** FounderReach matching and email draft generation are deterministic (rule-based, keyword-based). The Groq and Gemini key pools exist in the base Finimatic codebase for other features (agent widget, draft generation) but are **not invoked** by any FounderReach endpoint.

- Groq/Gemini keys are stored in the existing settings DB (Fernet-encrypted), never in `.env` or Vite config.
- `VITE_API_URL` is the only Vite env var. No `GROQ_API_KEY` or `GEMINI_API_KEY` added to frontend.
- Cost: $0 for AI in FounderReach.

---

## 6. Tech stack and architecture

### Tech stack
| Layer | Technology |
|-------|------------|
| Backend language | Python 3.11 |
| Backend framework | FastAPI |
| Database | SQLite (development), PostgreSQL (production) |
| ORM / Migrations | SQLAlchemy 2.0 / Alembic |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| State | React hooks + localStorage (history) / sessionStorage (draft text) |
| Testing | pytest (backend); no frontend test suite |
| Deployment | Render (backend), Vercel (frontend) |

### Architecture
```
Browser (React/Vite)
      │ HTTP/JSON (VITE_API_URL)
      ▼
FastAPI (Python)
├─ /api/profile          ← resume parse, profile CRUD
├─ /api/startups         ← startup/founder CRUD, CSV, seed
├─ /api/matches          ← matching, drafts, test-send, history
├─ /api/overview         ← metrics from DB
├─ /api/agent            ← floating assistant (reused base module)
└─ … (existing Finimatic routes)
      │
      ▼
SQLite/PostgreSQL
  tables: student_profiles, startups, founders,
          founder_matches, founder_outreach_drafts,
          outreach_status_events, test_outbox_emails
```

### Architecture diagram (mermaid)
```mermaid
flowchart TB
    User[Student User]
    UI[React Frontend - Vite/Tailwind]
    API[FastAPI Backend]
    DB[(SQLite / PostgreSQL)]
    
    User <--> UI
    UI -->|REST/JSON| API
    API -->|SQL| DB
    
    subgraph FounderReach Modules
        PR[Profile: resume parse, CRUD]
        SU[Startups: CRUD, CSV, seed]
        MT[Matching: 30/25/20/15/10 score]
        EM[Email Studio: grounded drafts, fake test-send]
        TR[Tracker: status history]
        OV[Overview: DB metrics]
    end
    
    API --> PR & SU & MT & EM & TR & OV
    
    subgraph Reused Base (Finimatic)
        AU[Agent widget]
        SE[Settings & crypto]
        SD[Send/SMTP - test-only]
    end
    
    API --> AU & SE & SD
    
    style DB fill:#f9f,stroke:#333
    style UI fill:#bbf,stroke:#333
    style API fill:#bfb,stroke:#333
```

### Architecture decisions
1. **Deterministic, not LLM-based, for matching and drafts.** Ensures reproducibility, zero AI cost, and no hallucinated founder facts. LLM pools remain available in the base for the separate agent widget but are gated out of FounderReach.
2. **Request-scoped pipeline, no APScheduler for agent.** Matches are computed on demand via `POST /api/matches/recompute`; no background match jobs.
3. **Test-only transport.** `FakeTransport` is always used for FounderReach test-send; live SMTP is blocked by `test_only_mode`. No real founder emails are ever stored as verified unless published on a primary source.
4. **Founder records kept separate from contacts.** Startups/founders are research-only records; they are not auto-converted into outbound contacts unless a verified public email exists (which never happens in the curated set).
5. **JSON-encoded list columns** (`target_roles`, `skills`, `projects`, etc.) stored as `TEXT` in SQLite for schema simplicity, decoded on read.

---

## 7. Costs

All FounderReach components use free open-source libraries. No paid APIs, no paid email-finding, no paid AI.

### Estimated cost per 1,000 founders

| Component | Method | Cost per 1,000 founders | Notes |
|-----------|--------|------------------------|-------|
| Startup/founder data | Manual curation from public directories + official sites | $0 | Labor only; no data purchase |
| Email finding | None (emails marked unknown unless published) | $0 | No paid finder/verifier |
| Matching + scoring | Deterministic Python (in-house) | $0 | No LLM tokens |
| Email draft generation | Deterministic template (in-house) | $0 | No LLM tokens |
| Test email delivery | In-memory FakeTransport | $0 | Not real delivery |
| Backend hosting | Render (free tier) or self-hosted | $0–$25/mo | Depends on chosen host; dev is free SQLite |
| Frontend hosting | Vercel (free tier) | $0 | |
| **Total estimated cost per 1,000 founders** | | **$0** | Excludes labor and optional hosting |

### Free vs. paid optional services
- **Free (used):** Y Combinator directory, official company websites, pypdf/python-docx, FastAPI, SQLAlchemy, SQLite, React/Vite/Tailwind, pytest, FakeTransport.
- **Paid optional (not used, not integrated):** Hunter.io, Apollo, Snov.io (email finding); ZeroBounce/NeverBounce (verification); Groq/Gemini API calls (LLM matching/drafts); SendGrid/Postmark (real email delivery); Render paid plans / Vercel Pro (hosting scale).

Cost estimates dated 2026-12-07. Vendor pricing was not verified because no paid services are used; therefore no per-unit paid pricing is quoted. If paid hosting or email delivery is added later, cost per 1,000 founders would exceed $0.

---

## 8. Limitations and trade-offs

### Implementation limitations
1. **No frontend test suite.** 0 frontend test files exist. UI correctness is verified by build passing and manual review, not automated tests.
2. **Resume parsing is keyword/heuristic-based.** Scanned PDFs (image-only) cannot be parsed without OCR; the parser returns a clear error instead of guessing.
3. **Name extraction heuristic.** Full name is taken from the first non-header line of the resume; may misfire on unusual layouts. Confidence scoring and manual editing mitigate this.
4. **Single profile model.** `student_profiles` stores one active profile (first row); no multi-profile or auth layer. Suitable for single-student use; not multi-tenant.
5. **No real email delivery.** Test-send goes to the user's own address or `.invalid` only. Founder outreach is intentionally not connected to a real SMTP send path.
6. **Curated dataset is static.** 34 startups seeded from public sources; not continuously refreshed. CSV import/export allows manual expansion.
7. **No founder email verification.** All curated founder emails are `unknown`. No email-finding service was integrated, so outreach to founders remains manual and test-only.
8. **Matching is keyword-overlap based.** It does not understand semantic nuance (e.g. "React experience" vs "built with React" are handled by keyword match, but deeper semantic equivalence is not captured).
9. **SQLite in development.** Concurrent writes may lock; production should use PostgreSQL (configured via `DATABASE_URL`).
10. **No authentication/authorization.** Any API caller can read/write profiles and matches. Intended for single-user local/demo use.

### Trade-offs
- **Deterministic matching over semantic LLM matching:** Cheaper, reproducible, auditable, but less nuanced.
- **Manual curation over scraping:** Legally safe and high-quality, but limited to 34 startups and not auto-updating.
- **Test-only delivery over real sending:** Zero risk of spam or unsolicited founder email, but cannot validate real deliverability.
- **JSON-encoded list columns over normalized join tables:** Simpler schema and migrations, but less query-efficient for list operations.

---

## 9. Beyond the product

### Future scaling
1. **Multi-user auth:** Add authentication and per-user profile isolation so multiple students can use the app simultaneously.
2. **PostgreSQL production:** Migrate from SQLite to PostgreSQL for concurrency and hosted deployment.
3. **Continuous startup discovery:** Periodic, permission-respecting refresh of the startup dataset from public directories (YC, incubators), with founder email confidence tracking.
4. **Optional LLM personalization:** Opt-in Groq/Gemini draft generation using existing key pools, with strict fact-grounding and user review before any save.
5. **Real (opt-in) email delivery:** Connect to an SMTP provider only after explicit user consent and verified sender identity; keep founder outreach test-only by default.
6. **Response tracking:** Integrate IMAP fetch (already present in base) to log founder replies into the outreach tracker automatically.
7. **Mobile-responsive refinements:** The widget and panels are functional; further polish for small screens.
8. **Analytics:** Funnel conversion rates (profile → match → draft → test-send → reply) computed from `outreach_status_events`.

### Product direction
FounderReach AI is positioned as a **student-first, ethical outreach tool**: transparent scoring, no fabricated data, no unsolicited founder email, and full user control over every draft. The matching algorithm and dataset are auditable, which differentiates it from black-box lead-generation platforms.

---

**End of methodology document.** This document is accurate to the implemented codebase as of 2026-12-07. No costs, sources, tests, or performance metrics have been fabricated.