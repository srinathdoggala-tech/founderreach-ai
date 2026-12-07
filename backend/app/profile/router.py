from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.audit.service import emit_event
from app.core.time import iso
from app.db.models import StudentProfile
from app.db.session import get_db
from app.profile.resume_parser import MAX_RESUME_BYTES, ResumeParseError, parse_resume
from app.send.smtp_adapter import is_live_send_allowed
from app.settings.service import get_value, seed_settings, set_value

router = APIRouter(prefix="/api/profile", tags=["profile"])


class ProjectItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str = ""
    summary: str = ""
    url: str = ""


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str | None = None
    email: str | None = None
    college: str | None = None
    degree: str | None = None
    graduation_year: str | None = None
    city: str | None = None
    target_roles: list[str] | None = None
    preferred_sectors: list[str] | None = None
    preferred_stages: list[str] | None = None
    skills: list[str] | None = None
    projects: list[ProjectItem] | None = None
    education_history: list[str] | None = None
    experience: list[str] | None = None
    certifications: list[str] | None = None
    career_interests: list[str] | None = None
    extraction_confidence: dict[str, float] | None = None
    github_url: str | None = None
    linkedin_url: str | None = None
    portfolio_url: str | None = None
    availability: str | None = None
    bio: str | None = None
    offer_pitch: str | None = None
    tone: str | None = None
    signature: str | None = None


def _decode_list(raw: str | None) -> list[Any]:
    try:
        parsed = json.loads(raw or "[]")
        return parsed if isinstance(parsed, list) else []
    except json.JSONDecodeError:
        return []


def _decode_object(raw: str | None) -> dict[str, Any]:
    try:
        parsed = json.loads(raw or "{}")
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        return {}


def _clean_str_list(values: list[str] | None) -> list[str]:
    if values is None:
        return []
    seen: set[str] = set()
    cleaned: list[str] = []
    for item in values:
        text = str(item or "").strip()
        key = text.lower()
        if text and key not in seen:
            seen.add(key)
            cleaned.append(text)
    return cleaned


def _completeness(profile: StudentProfile) -> tuple[int, list[str]]:
    missing: list[str] = []
    checks = [
        (bool(profile.full_name.strip()), "full_name", 15),
        (bool(profile.college.strip()), "college", 10),
        (bool(_decode_list(profile.target_roles)), "target_roles", 20),
        (bool(_decode_list(profile.skills)), "skills", 25),
        (bool(profile.offer_pitch.strip() or profile.bio.strip()), "offer_pitch", 15),
        (bool(profile.github_url.strip() or profile.portfolio_url.strip() or _decode_list(profile.projects)), "proof_of_work", 15),
    ]
    score = 0
    for ok, field, weight in checks:
        if ok:
            score += weight
        else:
            missing.append(field)
    return score, missing


def profile_to_dict(row: StudentProfile) -> dict:
    completeness, missing = _completeness(row)
    return {
        "id": row.id,
        "full_name": row.full_name,
        "email": row.email,
        "college": row.college,
        "degree": row.degree,
        "graduation_year": row.graduation_year,
        "city": row.city,
        "target_roles": _decode_list(row.target_roles),
        "preferred_sectors": _decode_list(row.preferred_sectors),
        "preferred_stages": _decode_list(row.preferred_stages),
        "skills": _decode_list(row.skills),
        "projects": _decode_list(row.projects),
        "education_history": _decode_list(row.education_history),
        "experience": _decode_list(row.experience),
        "certifications": _decode_list(row.certifications),
        "career_interests": _decode_list(row.career_interests),
        "extraction_confidence": _decode_object(row.extraction_confidence),
        "github_url": row.github_url,
        "linkedin_url": row.linkedin_url,
        "portfolio_url": row.portfolio_url,
        "availability": row.availability,
        "bio": row.bio,
        "offer_pitch": row.offer_pitch,
        "tone": row.tone,
        "signature": row.signature,
        "completeness_score": completeness,
        "missing_fields": missing,
        "is_complete": completeness >= 70,
        "created_at": iso(row.created_at),
        "updated_at": iso(row.updated_at),
    }


def get_or_create_profile(db: Session) -> StudentProfile:
    row = db.query(StudentProfile).order_by(StudentProfile.created_at.asc()).first()
    if row is None:
        row = StudentProfile()
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


def _sync_profile_to_settings(db: Session, row: StudentProfile) -> None:
    seed_settings(db)
    roles = _decode_list(row.target_roles)
    skills = _decode_list(row.skills)
    projects = _decode_list(row.projects)
    first_role = str(roles[0]) if roles else row.degree or "Software Engineering Intern"
    pitch = row.offer_pitch.strip()
    if not pitch:
        parts: list[str] = []
        if skills:
            parts.append(f"shipping production features in {', '.join(skills[:5])}")
        if projects and isinstance(projects[0], dict) and projects[0].get("title"):
            parts.append(f"backed by proof-of-work including {projects[0]['title']}")
        pitch = " and ".join(parts) if parts else row.bio.strip()

    signature = row.signature.strip()
    if not signature and row.full_name.strip():
        meta_line = " · ".join(part for part in (row.degree.strip(), row.college.strip()) if part)
        links = " | ".join(part for part in (row.github_url.strip(), row.linkedin_url.strip()) if part)
        signature_lines = ["Best regards,", row.full_name.strip()]
        if meta_line:
            signature_lines.append(meta_line)
        if links:
            signature_lines.append(links)
        signature = "\n".join(signature_lines)
        row.signature = signature

    if row.full_name.strip():
        set_value(db, "sender_name", row.full_name.strip())
    if first_role:
        set_value(db, "sender_role", first_role)
    if pitch:
        set_value(db, "sender_offer", pitch)
        set_value(db, "campaign_context", f"Student seeking {', '.join(roles[:3]) or first_role}. {pitch}")
    if row.tone.strip():
        set_value(db, "sender_tone", row.tone.strip())
    if signature:
        set_value(db, "sender_signature", signature)
    if not is_live_send_allowed(db) and row.email.strip() and not get_value(db, "gmail_user"):
        set_value(db, "gmail_user", row.email.strip().lower())


@router.get("")
def read_profile(db: Session = Depends(get_db)):
    row = get_or_create_profile(db)
    return profile_to_dict(row)


@router.put("")
def update_profile(payload: ProfileUpdate, db: Session = Depends(get_db)):
    row = get_or_create_profile(db)
    scalar_fields = (
        "full_name",
        "email",
        "college",
        "degree",
        "graduation_year",
        "city",
        "github_url",
        "linkedin_url",
        "portfolio_url",
        "availability",
        "bio",
        "offer_pitch",
        "tone",
        "signature",
    )
    for field in scalar_fields:
        value = getattr(payload, field)
        if value is not None:
            setattr(row, field, value.strip() if isinstance(value, str) else value)

    if payload.target_roles is not None:
        row.target_roles = json.dumps(_clean_str_list(payload.target_roles))
    if payload.preferred_sectors is not None:
        row.preferred_sectors = json.dumps(_clean_str_list(payload.preferred_sectors))
    if payload.preferred_stages is not None:
        row.preferred_stages = json.dumps(_clean_str_list(payload.preferred_stages))
    if payload.skills is not None:
        row.skills = json.dumps(_clean_str_list(payload.skills))
    if payload.projects is not None:
        cleaned_projects = [
            {
                "title": item.title.strip(),
                "summary": item.summary.strip(),
                "url": item.url.strip(),
            }
            for item in payload.projects
            if item.title.strip() or item.summary.strip()
        ]
        row.projects = json.dumps(cleaned_projects)

    for field in ("education_history", "experience", "certifications", "career_interests"):
        value = getattr(payload, field)
        if value is not None:
            setattr(row, field, json.dumps(_clean_str_list(value)))
    if payload.extraction_confidence is not None:
        row.extraction_confidence = json.dumps({
            str(key): max(0.0, min(1.0, float(value)))
            for key, value in payload.extraction_confidence.items()
        })

    _sync_profile_to_settings(db, row)
    emit_event(db, "profile.updated", entity_type="student_profile", entity_id=row.id, payload={"full_name": row.full_name})
    db.commit()
    db.refresh(row)
    return profile_to_dict(row)


@router.post("/resume/parse")
async def parse_resume_upload(file: UploadFile = File(...)):
    filename = file.filename or "resume"
    suffix = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if suffix not in {"pdf", "docx"}:
        raise HTTPException(status_code=415, detail="Unsupported file type. Upload a PDF or DOCX resume.")
    content = await file.read(MAX_RESUME_BYTES + 1)
    await file.close()
    if len(content) > MAX_RESUME_BYTES:
        raise HTTPException(status_code=413, detail="Resume is too large. Maximum upload size is 10 MB.")
    try:
        return parse_resume(filename, content)
    except ResumeParseError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/sample")
def load_sample_profile(db: Session = Depends(get_db)):
    row = get_or_create_profile(db)
    row.full_name = "Arjun Sharma"
    row.email = "arjun.sharma@student.example.test"
    row.college = "NIT Karnataka, Surathkal"
    row.degree = "B.Tech Computer Science"
    row.graduation_year = "2026"
    row.city = "Bengaluru"
    row.target_roles = json.dumps(["Full-Stack Intern", "Backend Engineering Intern", "AI Engineering Intern"])
    row.preferred_sectors = json.dumps(["Fintech", "AI & Developer Tools", "SaaS & Workflow"])
    row.preferred_stages = json.dumps(["Pre-Seed", "Seed", "Series A"])
    row.skills = json.dumps(["Python", "FastAPI", "TypeScript", "React", "PostgreSQL", "Docker", "SQLite"])
    row.projects = json.dumps(
        [
            {
                "title": "UPI Reconciliation Microservice",
                "summary": "FastAPI + PostgreSQL webhook worker processing 10k mock settlements/min with idempotency keys.",
                "url": "https://github.example.test/arjun/upi-recon",
            },
            {
                "title": "Indic DocEval Harness",
                "summary": "Deterministic extraction benchmark suite and React trace viewer for noisy invoice tables.",
                "url": "https://github.example.test/arjun/indic-doceval",
            },
        ]
    )
    row.github_url = "https://github.example.test/arjun-sharma"
    row.linkedin_url = "https://linkedin.example.test/in/arjun-sharma-dev"
    row.portfolio_url = "https://arjunbuilds.example.test"
    row.availability = "Immediate · 6 months full-time internship"
    row.bio = "Final-year CS undergrad shipping full-stack web apps, clean backend APIs, and applied AI tools."
    row.offer_pitch = "shipping production Python/FastAPI APIs and TypeScript/React interfaces fast with zero hand-holding"
    row.tone = "Concise & Technical"
    row.signature = "Best regards,\nArjun Sharma\nB.Tech CSE '26 · NITK Surathkal"

    _sync_profile_to_settings(db, row)
    emit_event(db, "profile.sample_loaded", entity_type="student_profile", entity_id=row.id)
    db.commit()
    db.refresh(row)
    return profile_to_dict(row)
