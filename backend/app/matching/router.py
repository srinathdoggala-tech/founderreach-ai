from __future__ import annotations

import json
import asyncio
from functools import partial
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.audit.service import emit_event
from app.core.time import iso
from app.core.time import utcnow
from app.db.models import Founder, FounderMatch, FounderOutreachDraft, OutreachStatusEvent, Startup, StudentProfile, TestOutboxEmail
from app.db.session import get_db
from app.matching.service import recompute_matches_for_profile
from app.profile.router import get_or_create_profile
from app.send.fake_transport import FakeTransport
from app.startups.router import founder_to_dict, startup_to_dict

router = APIRouter(prefix="/api/matches", tags=["matches"])


class MatchPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal[
        "discovered", "matched", "drafted", "reviewed", "test_sent", "contacted",
        "replied", "follow_up_required", "closed", "new", "shortlisted", "dismissed",
    ]
    note: str = ""


class MatchDraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    pass


class FounderDraftUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    subject: str
    body: str
    reviewed: bool = True


class TestSendDraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    test_recipient: str | None = None


def _decode_reasons(raw: str | None) -> list[str]:
    try:
        parsed = json.loads(raw or "[]")
        return [str(x) for x in parsed] if isinstance(parsed, list) else []
    except json.JSONDecodeError:
        return []


def _decode_json(raw: str | None, fallback):
    try:
        return json.loads(raw or "")
    except (json.JSONDecodeError, TypeError):
        return fallback


def _missing_facts_for_draft(profile: StudentProfile, startup: Startup, founder: Founder | None) -> list[str]:
    missing: list[str] = []
    if not profile.full_name.strip():
        missing.append("Candidate full name missing in My Profile")
    if not (_decode_json(profile.skills, []) or _decode_json(profile.projects, [])):
        missing.append("Add candidate skills or resume projects in My Profile")
    if not founder or not founder.full_name.strip():
        missing.append("Verified founder identity not yet attached")
    if not (startup.summary.strip() and startup.source_url.strip()):
        missing.append("Startup description or public source URL missing")
    if not founder or not (founder.email and founder.email_confidence in {"publicly_published", "independently_verified"}):
        missing.append("Founder email is unverified/unknown — verify before any outside outreach")
    return missing


def founder_draft_to_dict(
    row: FounderOutreachDraft,
    *,
    startup: Startup | None = None,
    founder: Founder | None = None,
    profile: StudentProfile | None = None,
    match: FounderMatch | None = None,
) -> dict:
    missing_facts = (
        _missing_facts_for_draft(profile, startup, founder)
        if profile is not None and startup is not None
        else []
    )
    return {
        "id": row.id,
        "profile_id": row.profile_id,
        "startup_id": row.startup_id,
        "founder_id": row.founder_id,
        "match_id": match.id if match else None,
        "startup_name": startup.name if startup else "",
        "startup_website": startup.website_url if startup else "",
        "startup_source_url": startup.source_url if startup else "",
        "founder_name": founder.full_name if founder else "",
        "founder_role": founder.role if founder else "",
        "founder_email_confidence": founder.email_confidence if founder else "unknown",
        "recipient_email": row.recipient_email,
        "subject": row.subject,
        "body": row.body,
        "facts_used": _decode_json(row.facts_used, []),
        "missing_facts": missing_facts,
        "needs_manual_personalization": row.needs_manual_personalization,
        "reviewed": row.reviewed,
        "status": row.status,
        "created_at": iso(row.created_at),
        "updated_at": iso(row.updated_at),
    }


def _grounded_draft(profile: StudentProfile, startup: Startup, founder: Founder | None) -> tuple[str, str, list[dict], bool]:
    facts: list[dict] = []
    name = profile.full_name.strip()
    first_name = (founder.full_name.split()[0] if founder and founder.full_name.strip() else "there")
    skill_list = _decode_json(profile.skills, [])
    skills = [str(item).strip() for item in skill_list if str(item).strip()] if isinstance(skill_list, list) else []
    project_list = _decode_json(profile.projects, [])
    projects = [item for item in project_list if isinstance(item, dict) and (item.get("title") or item.get("summary"))] if isinstance(project_list, list) else []
    project = projects[0] if projects else None

    company_fact = ""
    if startup.source_url and startup.summary.strip():
        company_fact = startup.summary.strip()
        facts.append({"label": "Startup description", "value": company_fact, "source_url": startup.source_url})
    elif startup.source_url and startup.sector.strip().casefold() not in {"", "unknown"}:
        company_fact = f"its work in {startup.sector.strip()}"
        facts.append({"label": "Startup industry", "value": startup.sector.strip(), "source_url": startup.source_url})

    opener = f"I came across {startup.name} through its public company profile."
    if startup.source_url:
        facts.append({"label": "Company profile", "value": startup.name, "source_url": startup.source_url})
    if company_fact:
        opener += f" I was interested in {company_fact.rstrip('.')}."
    proof = ""
    if project:
        title = str(project.get("title") or "").strip()
        summary = str(project.get("summary") or "").strip()
        proof = f"One relevant project is {title}" if title else f"One project I built is {summary[:160]}"
        if title and summary:
            proof += f", where I {summary[0].lower() + summary[1:]}"
        proof += "."
        facts.append({"label": "Candidate project", "value": " — ".join(part for part in (title, summary) if part), "source_url": "Candidate profile"})
    elif skills:
        proof = f"My technical background includes {', '.join(skills[:5])}."
        facts.append({"label": "Candidate skills", "value": ", ".join(skills[:5]), "source_url": "Candidate profile"})

    role_list = _decode_json(profile.target_roles, [])
    roles = [str(item).strip() for item in role_list if str(item).strip()] if isinstance(role_list, list) else []
    role_text = roles[0] if roles else "an early-career engineering opportunity"
    if roles:
        facts.append({"label": "Career goal", "value": role_text, "source_url": "Candidate profile"})

    greeting = f"Hi {first_name}," if founder and founder.full_name.strip() else "Hello,"
    body_parts = [greeting, opener]
    if name or profile.college:
        intro = "I am"
        if name:
            intro += f" {name}"
        if profile.degree:
            intro += f", a {profile.degree.strip()} student"
        elif profile.college:
            intro += " a student"
        if profile.college:
            intro += f" at {profile.college.strip()}"
        if roles:
            intro += f", exploring {role_text} roles"
        body_parts.append(intro + ".")
        facts.append({"label": "Candidate education", "value": ", ".join(part for part in (profile.degree, profile.college) if part), "source_url": "Candidate profile"})
    if proof:
        body_parts.append(proof)
    body_parts.extend([
        "Would you be open to a brief conversation about how I could contribute?",
        f"Best regards,\n{name or '[Your name]'}",
    ])
    insufficient = not founder or not company_fact or not (project or skills) or not name
    subject = f"Exploring an opportunity at {startup.name}"[:90]
    return subject, "\n\n".join(body_parts), facts, insufficient


def _record_status(db: Session, row: FounderMatch, next_status: str, note: str = "") -> None:
    if row.status == next_status:
        return
    db.add(OutreachStatusEvent(
        match_id=row.id,
        from_status=row.status,
        to_status=next_status,
        note=note.strip(),
        changed_by="user",
    ))
    row.status = next_status


def match_to_dict(row: FounderMatch, startup: Startup | None, founder: Founder | None = None) -> dict:
    return {
        "id": row.id,
        "profile_id": row.profile_id,
        "startup_id": row.startup_id,
        "contact_id": row.contact_id,
        "founder_id": row.founder_id,
        "score": row.score,
        "match_breakdown": _decode_json(row.match_breakdown, {}),
        "matching_skills": _decode_json(row.matching_skills, []),
        "matching_projects": _decode_json(row.matching_projects, []),
        "missing_information": _decode_json(row.missing_information, []),
        "tier": row.tier,
        "reasons": _decode_reasons(row.reasons),
        "recommended_angle": row.recommended_angle,
        "status": row.status,
        "created_at": iso(row.created_at),
        "updated_at": iso(row.updated_at),
        "startup": startup_to_dict(startup) if startup else None,
        "founder": founder_to_dict(founder) if founder else None,
    }


@router.get("")
def list_matches(
    tier: str = Query(default=""),
    status: str = Query(default=""),
    industry: str = Query(default=""),
    city: str = Query(default=""),
    stage: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=100, ge=1, le=250),
    db: Session = Depends(get_db),
):
    profile = get_or_create_profile(db)
    query = db.query(FounderMatch).filter(FounderMatch.profile_id == profile.id)
    if tier:
        query = query.filter(FounderMatch.tier == tier)
    if status:
        query = query.filter(FounderMatch.status == status)
    rows = query.order_by(FounderMatch.score.desc()).all()
    startup_ids = [row.startup_id for row in rows]
    startups_by_id = (
        {s.id: s for s in db.query(Startup).filter(Startup.id.in_(startup_ids)).all()}
        if startup_ids
        else {}
    )
    founders_by_id = ({f.id: f for f in db.query(Founder).filter(Founder.id.in_([row.founder_id for row in rows if row.founder_id])).all()} if rows else {})
    if industry or city or stage:
        rows = [row for row in rows if (startup := startups_by_id.get(row.startup_id)) and
                (not industry or industry.casefold() in " ".join([startup.sector, " ".join(_decode_json(startup.industry_tags, []))]).casefold()) and
                (not city or startup.city.casefold() == city.casefold()) and
                (not stage or startup.stage.casefold() == stage.casefold())]
    total = len(rows)
    offset = (page - 1) * page_size
    page_rows = rows[offset : offset + page_size]
    items = [match_to_dict(row, startups_by_id.get(row.startup_id), founders_by_id.get(row.founder_id)) for row in page_rows]
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.post("/recompute")
def recompute_matches(db: Session = Depends(get_db)):
    profile = get_or_create_profile(db)
    rows = recompute_matches_for_profile(db, profile)
    emit_event(db, "matches.recomputed", entity_type="student_profile", entity_id=profile.id, payload={"count": len(rows)})
    db.commit()
    return list_matches(tier="", status="", industry="", city="", stage="", page=1, page_size=100, db=db)


@router.patch("/{match_id}")
def patch_match(match_id: str, payload: MatchPatch, db: Session = Depends(get_db)):
    row = db.get(FounderMatch, match_id)
    if not row:
        raise HTTPException(status_code=404, detail="match not found")
    status_map = {"new": "matched", "shortlisted": "matched", "dismissed": "closed"}
    next_status = status_map.get(payload.status, payload.status)
    _record_status(db, row, next_status, payload.note)
    startup = db.get(Startup, row.startup_id)
    founder = db.get(Founder, row.founder_id) if row.founder_id else None
    emit_event(db, "match.updated", entity_type="founder_match", entity_id=row.id, payload={"status": row.status, "manual_status": row.status in {"contacted", "replied"}})
    db.commit()
    db.refresh(row)
    return match_to_dict(row, startup, founder)


@router.post("/{match_id}/draft")
async def create_draft_from_match(match_id: str, payload: MatchDraftRequest | None = None, db: Session = Depends(get_db)):
    del payload
    row = db.get(FounderMatch, match_id)
    if not row:
        raise HTTPException(status_code=404, detail="match not found")
    startup = db.get(Startup, row.startup_id)
    if not startup:
        raise HTTPException(status_code=404, detail="startup not found")
    profile = get_or_create_profile(db)
    founder = db.get(Founder, row.founder_id) if row.founder_id else None
    subject, body, facts, needs_manual = _grounded_draft(profile, startup, founder)
    draft = FounderOutreachDraft(
        profile_id=profile.id,
        startup_id=startup.id,
        founder_id=founder.id if founder else None,
        recipient_email=None,
        subject=subject,
        body=body,
        facts_used=json.dumps(facts),
        needs_manual_personalization=needs_manual,
        status="drafted",
    )
    db.add(draft)
    _record_status(db, row, "drafted", "Draft created using saved profile facts")
    emit_event(db, "founder_draft.created", entity_type="founder_outreach_draft", entity_id=draft.id, payload={"match_id": row.id, "needs_manual_personalization": needs_manual})
    db.commit()
    db.refresh(row)
    return {
        "match": match_to_dict(row, startup, founder),
        "draft": founder_draft_to_dict(draft, startup=startup, founder=founder, profile=profile, match=row),
    }


@router.get("/founder-drafts")
def list_founder_drafts(db: Session = Depends(get_db)):
    rows = db.query(FounderOutreachDraft).order_by(FounderOutreachDraft.updated_at.desc()).all()
    startups = {s.id: s for s in db.query(Startup).all()}
    founders = {f.id: f for f in db.query(Founder).all()}
    profiles = {p.id: p for p in db.query(StudentProfile).all()}
    matches = db.query(FounderMatch).all()
    match_by_key = {(m.profile_id, m.startup_id, m.founder_id): m for m in matches}
    return {
        "items": [
            founder_draft_to_dict(
                row,
                startup=startups.get(row.startup_id),
                founder=founders.get(row.founder_id) if row.founder_id else None,
                profile=profiles.get(row.profile_id),
                match=match_by_key.get((row.profile_id, row.startup_id, row.founder_id)),
            )
            for row in rows
        ],
        "total": len(rows),
    }


@router.patch("/founder-drafts/{draft_id}")
def update_founder_draft(draft_id: str, payload: FounderDraftUpdate, db: Session = Depends(get_db)):
    draft = db.get(FounderOutreachDraft, draft_id)
    if not draft:
        raise HTTPException(status_code=404, detail="draft not found")
    draft.subject = payload.subject.strip()[:120]
    draft.body = payload.body.strip()[:12000]
    draft.reviewed = payload.reviewed
    draft.status = "reviewed" if payload.reviewed else "drafted"
    match = db.query(FounderMatch).filter(
        FounderMatch.profile_id == draft.profile_id,
        FounderMatch.startup_id == draft.startup_id,
        FounderMatch.founder_id == draft.founder_id,
    ).first()
    if match:
        _record_status(db, match, "reviewed" if payload.reviewed else "drafted", "Founder email draft reviewed and saved" if payload.reviewed else "Draft reopened")
    emit_event(db, "founder_draft.updated", entity_type="founder_outreach_draft", entity_id=draft.id, payload={"reviewed": draft.reviewed})
    db.commit()
    db.refresh(draft)
    startup = db.get(Startup, draft.startup_id)
    founder = db.get(Founder, draft.founder_id) if draft.founder_id else None
    profile = db.get(StudentProfile, draft.profile_id)
    return founder_draft_to_dict(draft, startup=startup, founder=founder, profile=profile, match=match)


@router.post("/founder-drafts/{draft_id}/regenerate")
def regenerate_founder_draft(draft_id: str, db: Session = Depends(get_db)):
    draft = db.get(FounderOutreachDraft, draft_id)
    if not draft:
        raise HTTPException(status_code=404, detail="draft not found")
    profile = db.get(StudentProfile, draft.profile_id)
    startup = db.get(Startup, draft.startup_id)
    founder = db.get(Founder, draft.founder_id) if draft.founder_id else None
    if not profile or not startup:
        raise HTTPException(status_code=409, detail="Draft source records are no longer available")
    draft.subject, draft.body, facts, draft.needs_manual_personalization = _grounded_draft(profile, startup, founder)
    draft.facts_used = json.dumps(facts)
    draft.reviewed = False
    draft.status = "drafted"
    emit_event(db, "founder_draft.regenerated", entity_type="founder_outreach_draft", entity_id=draft.id, payload={"needs_manual_personalization": draft.needs_manual_personalization})
    db.commit()
    db.refresh(draft)
    match = db.query(FounderMatch).filter(
        FounderMatch.profile_id == draft.profile_id,
        FounderMatch.startup_id == draft.startup_id,
        FounderMatch.founder_id == draft.founder_id,
    ).first()
    return founder_draft_to_dict(draft, startup=startup, founder=founder, profile=profile, match=match)


@router.post("/founder-drafts/{draft_id}/test-send")
async def test_send_founder_draft(draft_id: str, payload: TestSendDraftRequest | None = None, db: Session = Depends(get_db)):
    draft = db.get(FounderOutreachDraft, draft_id)
    if not draft:
        raise HTTPException(status_code=404, detail="draft not found")
    if not draft.reviewed:
        raise HTTPException(status_code=409, detail="Review and save the draft before test delivery")
    profile = db.get(StudentProfile, draft.profile_id)
    founder = db.get(Founder, draft.founder_id) if draft.founder_id else None
    requested = ((payload.test_recipient if payload else None) or "").strip().lower()
    own_email = (profile.email or "").strip().lower() if profile else ""
    recipient = requested or own_email or "candidate-test@local.invalid"
    if "@" not in recipient:
        raise HTTPException(status_code=422, detail="Enter a valid test recipient email address")
    if founder and founder.email and recipient == founder.email.strip().lower():
        raise HTTPException(status_code=409, detail="Real founder emails cannot be used for test delivery")
    if requested and requested != own_email and not requested.endswith((".invalid", ".test", ".local")):
        if not own_email or requested != own_email:
            raise HTTPException(status_code=409, detail="Test delivery only permits your own profile email or a local test transport address")

    # The FounderReach test path always uses the in-memory fake transport.
    fake = FakeTransport()
    loop = asyncio.get_running_loop()
    result = await loop.run_in_executor(None, partial(
        fake.send,
        sender="founderreach-test@local.invalid",
        password="test-only",
        to=recipient,
        subject=f"[TEST ONLY] {draft.subject}",
        body=draft.body,
    ))
    outbox = TestOutboxEmail(
        sender="founderreach-test@local.invalid",
        recipient=recipient,
        subject=f"[TEST ONLY] {draft.subject}",
        body=draft.body,
        source="founderreach_test",
        draft_id=draft.id,
        provider_msg_id=result["message_id"],
        status="simulated_sent",
    )
    db.add(outbox)
    draft.recipient_email = recipient
    draft.status = "test_sent"
    match = db.query(FounderMatch).filter(
        FounderMatch.profile_id == draft.profile_id,
        FounderMatch.startup_id == draft.startup_id,
        FounderMatch.founder_id == draft.founder_id,
    ).first()
    if match:
        _record_status(db, match, "test_sent", f"Test-only delivery via fake transport to {recipient}")
    emit_event(db, "founder_draft.test_sent", entity_type="founder_outreach_draft", entity_id=draft.id, payload={"recipient": recipient, "transport": "fake"})
    db.commit()
    startup = db.get(Startup, draft.startup_id)
    return {
        "status": "simulated_sent",
        "recipient": recipient,
        "provider_msg_id": result["message_id"],
        "draft": founder_draft_to_dict(draft, startup=startup, founder=founder, profile=profile, match=match),
    }


@router.get("/{match_id}/history")
def match_status_history(match_id: str, db: Session = Depends(get_db)):
    if not db.get(FounderMatch, match_id):
        raise HTTPException(status_code=404, detail="match not found")
    rows = db.query(OutreachStatusEvent).filter(OutreachStatusEvent.match_id == match_id).order_by(OutreachStatusEvent.created_at.asc()).all()
    return {"items": [{"id": row.id, "from_status": row.from_status, "to_status": row.to_status, "note": row.note, "changed_by": row.changed_by, "created_at": iso(row.created_at)} for row in rows], "total": len(rows)}
