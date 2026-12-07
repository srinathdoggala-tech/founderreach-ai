import io
from datetime import timedelta

from app.core.time import utcnow
from app.db.models import Contact, FollowUpSequence
from app.db.session import SessionLocal
from app.followups.service import process_due_followups


def test_student_profile_crud_and_settings_sync(client):
    initial = client.get("/api/profile").json()
    assert initial["completeness_score"] == 0
    assert initial["is_complete"] is False

    sample = client.post("/api/profile/sample").json()
    assert sample["full_name"] == "Arjun Sharma"
    assert sample["is_complete"] is True
    assert "Python" in sample["skills"]

    updated = client.put(
        "/api/profile",
        json={
            "full_name": "Priya Nair",
            "college": "IIIT Hyderabad",
            "degree": "B.Tech CS",
            "graduation_year": "2026",
            "city": "Bengaluru",
            "target_roles": ["Backend Engineering Intern"],
            "skills": ["Python", "FastAPI", "PostgreSQL"],
            "offer_pitch": "shipping fault-tolerant FastAPI payment workers",
            "tone": "Direct",
        },
    ).json()
    assert updated["full_name"] == "Priya Nair"

    settings = client.get("/api/settings").json()
    assert settings["sender_name"] == "Priya Nair"
    assert settings["sender_role"] == "Backend Engineering Intern"
    assert "fault-tolerant FastAPI payment workers" in settings["sender_offer"]
    assert settings["sender_tone"] == "Direct"


def test_indian_startup_and_founder_database_seed_filters_csv_and_provenance(client):
    seeded = client.post("/api/startups/seed").json()
    assert seeded["added"] >= 30
    assert seeded["total"] >= 30
    assert seeded["founders_added"] >= 30

    fintech = client.get("/api/startups?sector=Fintech&city=Bengaluru&sort_by=name&sort_dir=asc&page=1&page_size=25").json()
    assert fintech["total"] >= 5
    razorpay = next(item for item in fintech["items"] if item["name"] == "Razorpay")
    assert razorpay["source_url"].startswith("https://")
    assert razorpay["founder_email"] is None
    assert razorpay["founder_email_confidence"] == "unknown"

    # Normalized founders endpoint lists real founders & confidence without fabricated emails
    founders = client.get("/api/startups/founders?q=Razorpay").json()
    assert founders["total"] >= 2
    assert {f["full_name"] for f in founders["items"]} >= {"Harshil Mathur", "Shashank Kumar"}
    assert all(f["email_confidence"] == "unknown" for f in founders["items"])

    # Research records must not blindly push unverified emails into contacts
    blocked = client.post(f"/api/startups/{razorpay['id']}/to-contact")
    assert blocked.status_code == 409

    # Manual startup & founder entry requires public source_url
    missing_source = client.post(
        "/api/startups",
        json={"name": "NoSourceCo", "sector": "SaaS", "city": "Pune", "founder_name": "Test Founder"},
    )
    assert missing_source.status_code == 422

    created = client.post(
        "/api/startups",
        json={
            "name": "DeccanCloud",
            "website_url": "https://deccancloud.example",
            "sector": "AI & Developer Tools",
            "stage": "Pre-Seed",
            "city": "Hyderabad",
            "hiring_status": "Actively Hiring Interns",
            "target_roles": ["AI Engineering Intern"],
            "tech_stack": ["Python", "FastAPI", "React"],
            "summary": "Inference scheduler for Indian SaaS apps.",
            "founder_name": "Raghav Kulkarni",
            "founder_role": "Founder",
            "founder_linkedin": "https://linkedin.com/in/example-public-founder",
            "source_url": "https://deccancloud.example/about",
        },
    )
    assert created.status_code == 200

    # Export & import CSV round-trip works
    exported = client.get("/api/startups/export.csv")
    assert exported.status_code == 200
    assert "Razorpay" in exported.text

    csv_upload = (
        "name,website_url,sector,stage,city,hiring_status,target_roles,tech_stack,summary,founder_name,founder_role,founder_email,founder_email_confidence,founder_linkedin,source_url,source_label,industry_tags\n"
        "NayaPay Studio,https://nayapaystudio.example,Fintech,Seed,Pune,Actively Hiring Interns,Backend Engineering Intern,Python|FastAPI,Merchant ledger tools,Meera Deshpande,CEO,,unknown,,https://nayapaystudio.example/team,Official team page,Fintech\n"
    ).encode("utf-8")
    imported = client.post(
        "/api/startups/import.csv",
        files={"file": ("startups.csv", io.BytesIO(csv_upload), "text/csv")},
    ).json()
    assert imported["added"] == 1


def test_deterministic_30_25_20_15_10_matching_grounded_email_studio_and_9_status_tracker(client):
    client.post("/api/profile/sample")
    client.post("/api/startups/seed")

    matches = client.post("/api/matches/recompute").json()
    assert matches["total"] >= 30
    top = matches["items"][0]
    breakdown = top["match_breakdown"]
    assert set(breakdown.keys()) == {
        "technical_skill_overlap",
        "project_relevance",
        "industry_interest",
        "career_goal_alignment",
        "education_experience_relevance",
    }
    assert breakdown["technical_skill_overlap"]["max"] == 30
    assert breakdown["project_relevance"]["max"] == 25
    assert breakdown["industry_interest"]["max"] == 20
    assert breakdown["career_goal_alignment"]["max"] == 15
    assert breakdown["education_experience_relevance"]["max"] == 10
    assert top["score"] == sum(part["score"] for part in breakdown.values())
    assert top["score"] >= 70
    assert top["tier"] == "high"
    assert len(top["reasons"]) >= 2

    # Filtered queries by industry, city, stage work reproducibly
    chennai_saas = client.get("/api/matches?industry=SaaS&city=Chennai").json()
    assert chennai_saas["total"] >= 1

    match_id = top["id"]

    # Grounded draft generation: only saved facts, explicit facts_used, status becomes "drafted"
    drafted = client.post(f"/api/matches/{match_id}/draft").json()
    assert drafted["match"]["status"] == "drafted"
    draft = drafted["draft"]
    assert draft["subject"]
    assert draft["body"]
    assert len(draft["facts_used"]) >= 2
    assert "Arjun Sharma" in draft["body"]

    # Must be reviewed before test-send is permitted
    blocked_send = client.post(f"/api/matches/founder-drafts/{draft['id']}/test-send")
    assert blocked_send.status_code == 409

    # Edit & mark reviewed -> updates pipeline status to "reviewed"
    reviewed = client.patch(
        f"/api/matches/founder-drafts/{draft['id']}",
        json={"subject": draft["subject"], "body": draft["body"] + "\n\nLooking forward to connecting.", "reviewed": True},
    ).json()
    assert reviewed["reviewed"] is True
    assert reviewed["status"] == "reviewed"

    # Regenerate resets reviewed flag & produces grounded draft cleanly
    regen = client.post(f"/api/matches/founder-drafts/{draft['id']}/regenerate").json()
    assert regen["reviewed"] is False

    # Mark reviewed again -> test-send delivers ONLY to user's own email via fake transport
    client.patch(
        f"/api/matches/founder-drafts/{draft['id']}",
        json={"subject": regen["subject"], "body": regen["body"], "reviewed": True},
    )
    sent = client.post(f"/api/matches/founder-drafts/{draft['id']}/test-send").json()
    assert sent["status"] == "simulated_sent"
    assert sent["recipient"] == "arjun.sharma@student.example.test"

    # Manual 9-status transitions (Contacted, Replied, Follow-up required, Closed) & History tracking
    for status_name in ("contacted", "replied", "follow_up_required", "closed"):
        res = client.patch(
            f"/api/matches/{match_id}",
            json={"status": status_name, "note": f"Moved to {status_name}"},
        )
        assert res.status_code == 200
        assert res.json()["status"] == status_name

    history = client.get(f"/api/matches/{match_id}/history").json()
    statuses_seen = [ev["to_status"] for ev in history["items"]]
    assert ["drafted", "reviewed", "test_sent", "contacted", "replied", "follow_up_required", "closed"] == statuses_seen

    # Feature 7 Overview metrics strictly reflect live database counts
    metrics = client.get("/api/overview/metrics").json()
    assert metrics["total_startups"] >= 30
    assert metrics["total_founders"] >= 30
    assert metrics["profile_completion"] == 100
    assert metrics["high_match_founders"] >= 1
    assert metrics["emails_drafted"] >= 1
    assert metrics["emails_reviewed"] >= 1
    assert metrics["test_sends"] >= 1
    assert metrics["outreach_pipeline"]["closed"] >= 1


def test_zero_key_workflows_drafts_campaigns_followups_and_reply_simulator(client, monkeypatch):
    monkeypatch.setenv("FINIMATIC_FAKE_AI", "0")
    client.post("/api/profile/sample")
    client.post("/api/settings/verify-smtp")
    client.post("/api/canary/send")
    client.post(
        "/api/settings",
        json={"dry_run": False, "send_window_start": "00:00", "send_window_end": "23:59", "send_delay_s": 0},
    )

    templates = client.post("/api/templates/seed").json()
    assert templates["added"] >= 3

    contact = client.post(
        "/api/contacts",
        json={
            "email": "founder.zero@example.test",
            "creator_name": "Ananya Iyer",
            "business_name": "SarvamDocs AI",
            "lead_category": "AI & Developer Tools",
            "personalization": "Multilingual invoice extraction SDK",
            "source": "manual",
        },
    ).json()

    draft = client.post("/api/drafts/generate", json={"contact_id": contact["id"], "provider": "auto"}).json()
    assert draft["ai_provider"] == "local"
    assert "SarvamDocs AI" in draft["body"]
    variants = client.post(f"/api/drafts/{draft['id']}/subject-variants").json()["variants"]
    assert len(variants) == 3

    campaign = client.post(
        "/api/campaigns",
        json={"name": "AI Internships Spring", "goal": "Land backend/AI startup internship", "provider": "auto"},
    ).json()
    assert campaign["step_1_draft"]["subject"]
    assert campaign["step_1_draft"]["body"]
    assert campaign["step_2_draft"]["body"]
    assert campaign["step_3_draft"]["body"]

    with SessionLocal() as db:
        stored_contact = db.get(Contact, contact["id"])
        assert stored_contact is not None
        db.add(
            FollowUpSequence(
                contact_id=stored_contact.id,
                draft_id=draft["id"],
                sequence_num=2,
                due_at=utcnow() - timedelta(hours=1),
                status="due",
            )
        )
        db.commit()
        res = process_due_followups(db)
        assert res["skipped"] == 1
    all_drafts = client.get("/api/drafts").json()["items"]
    fu_draft = next(d for d in all_drafts if d["id"] != draft["id"])
    assert "Brief friendly check-in" not in fu_draft["body"]
    assert "No hard sell" not in fu_draft["body"]
    assert "SarvamDocs AI" in fu_draft["body"]

    sim = client.post(
        "/api/replies/simulate",
        json={"contact_id": contact["id"], "preset": "positive_interest"},
    ).json()
    assert sim["classified_as"] == "reply"
    assert sim["intent"] == "positive_interest"

    reply_draft = client.post(
        f"/api/conversations/{contact['id']}/generate-reply",
        json={"provider": "auto"},
    ).json()
    assert reply_draft["provider"] == "local"
    assert "Ananya" in reply_draft["body"]

    agent_res = client.post(
        "/api/agent/chat",
        json={"session_token": "zero-key-session-123", "message": "who replied today?"},
    ).json()
    assert "Ananya" in agent_res["response"] or "SarvamDocs" in agent_res["response"] or "replied" in agent_res["response"].lower()
