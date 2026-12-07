# FounderReach AI

**Find the right founders. Start meaningful conversations.**

FounderReach AI is a cold-emailing and startup founder discovery platform for Indian students and early-career job seekers connecting with startup founders for internships and full-time roles.

It is built on top of **Finimatic Email Ops** (`Copyright (c) 2026 Ross Dmello`, MIT License — retained in [LICENSE](LICENSE)) and preserves its local SQLite architecture, policy gates, audit logging, and confirmation-harnessed floating assistant.

---

## Core Safety & Assignment Guarantees

- **No real emails to founders**: `test_only_mode` defaults to `true` and locks `GmailAdapter` to `FakeTransport` unless `FINIMATIC_ALLOW_LIVE_SEND=1` is explicitly set in the backend environment. All outbound emails, replies, follow-ups, and canary sends are stored in the `test_outbox_emails` SQLite table (`Test Outbox`) instead of hitting live SMTP or Gmail API endpoints.
- **Zero paid APIs or keys required**: Deterministic founder matching, curated Indian startup discovery (`@example.test` synthetic addresses), local cold-email & 3-step sequence generation (`backend/app/ai/local_engine.py`), follow-up drafting, reply simulation, and intent classification all work offline without Groq or Gemini keys. Optional Groq/Gemini keys can still be added in **Settings** (Fernet-encrypted at rest).
- **No secrets in Git**: Backend `.env`, `.venv/`, `*.db`, and frontend `.env` / `node_modules/` remain gitignored.

---

## 9-Screen SaaS Navigation

1. **Overview** — Funnel metrics, 1-click demo workspace setup, and student-to-founder checklist.
2. **My Profile** — Indian student profile, skills, target roles, projects, and auto-synced outreach signature (`GET/PUT /api/profile`).
3. **Discover Startups** — Curated 16-startup Indian founder directory (`Bengaluru`, `Mumbai`, `Delhi NCR`, `Hyderabad`, `Pune`, `Chennai`), search & filters, custom startup creation, and pipeline promotion (`GET/POST /api/startups`).
4. **Founder Matches** — Deterministic weighted matching (0–100 score, tier, reasons, recommended outreach angle) and 1-click **Draft Cold Email** (`GET/POST /api/matches`).
5. **Founder Profiles** — Active founder contacts directory, metadata tags, bulk draft generation, auto-reply overrides, and 7-day soft-delete restore (`/api/contacts`).
6. **Email Studio** — Personalized local/AI cold email composer, Drafts queue, reusable Templates (`{{first_name}}`, `{{business_name}}`, `{{niche}}`, `{{stage}}`), and 3-Step Sequences (`/api/drafts`, `/api/templates`, `/api/campaigns`).
7. **Outreach Tracker** — Persisted **Test Outbox**, **Founder Reply Simulator** (`POST /api/replies/simulate`), Send Queue, Follow-ups, Replies & Stops, Conversations, and Auto-Reply Review.
8. **Database** — Founder CSV Import (`import_templates/founders_import_template.csv` + preview/commit preserving extra metadata), Audit Logs, Suppressions, and Provider Health.
9. **Settings** — Safe Test-Send-Only transport lock (`Verify Test Outbox`, `Send Test Canary`), Dry-Run vs Test-Ready mode toggle, rate caps, send window, follow-up defaults, and optional Fernet-encrypted AI keys.

Plus `<AssistantWidget />` — a persistent floating assistant powered by `/api/agent/*` with strict 180-second single-use confirmation tokens (`pending_email_actions`).

---

## Local Development Setup (SQLite)

### 1. Backend (FastAPI + SQLite + Alembic)

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item sample.env.example .env
# Generate a local Fernet encryption key and put it into backend\.env as FERNET_KEY=...
python -c "from cryptography.fernet import Fernet; print('FERNET_KEY=' + Fernet.generate_key().decode())"
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

- Backend URL: `http://127.0.0.1:8000`
- Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

### 2. Frontend (React + Vite + TypeScript)

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

- Frontend URL: `http://localhost:5173`

### 3. Tests & Verification

```powershell
# Backend test suite
cd backend
$env:FINIMATIC_DISABLE_SCHEDULER="1"
$env:FINIMATIC_TRANSPORT="fake"
$env:FINIMATIC_FAKE_AI="1"
.\.venv\Scripts\python.exe -m pytest -q

# Frontend production build check
cd frontend
npm run build
```

---

## Attribution & License

FounderReach AI retains the upstream MIT license in [LICENSE](LICENSE) (`Copyright (c) 2026 Ross Dmello`) and extends the **Finimatic Email Ops** architecture (`db/models.py`, Alembic migrations `0001`–`0004`, `send/policy.py`, `send/queue_worker.py`, `replies/`, `conversations/`, `followups/`, `audit/`, `agent/`, and `floating-assistant/`).
