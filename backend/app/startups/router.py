from __future__ import annotations

import json
import csv
import io
import re
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.audit.service import emit_event
from app.core.time import iso
from app.db.models import Founder, FounderMatch, FounderOutreachDraft, OutreachStatusEvent, Startup
from app.db.session import get_db
from app.startups.seed_data import CURATED_INDIAN_STARTUPS

router = APIRouter(prefix="/api/startups", tags=["startups"])


class StartupCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str
    website_url: str = ""
    sector: str = "Unknown"
    stage: str = "Unknown"
    city: str = "Unknown"
    hiring_status: str = "Unknown"
    target_roles: list[str] = []
    tech_stack: list[str] = []
    summary: str = ""
    hook: str = ""
    founder_name: str = ""
    founder_role: str = "Founder"
    founder_email: str | None = None
    founder_linkedin: str = ""
    founder_email_confidence: Literal["publicly_published", "independently_verified", "inferred_unverified", "unknown"] = "unknown"
    source_url: str = ""
    source_urls: list[str] = []
    source_label: str = ""
    industry_tags: list[str] = []


class FounderCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str
    role: str = "Founder"
    background: str = ""
    experience: list[str] = []
    linkedin_url: str | None = None
    profile_url: str | None = None
    email: str | None = None
    email_confidence: Literal["publicly_published", "independently_verified", "inferred_unverified", "unknown"] = "unknown"
    email_source_url: str | None = None
    source_url: str = ""
    source_urls: list[str] = []


class FounderPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str | None = None
    role: str | None = None
    background: str | None = None
    experience: list[str] | None = None
    linkedin_url: str | None = None
    profile_url: str | None = None
    email: str | None = None
    email_confidence: Literal["publicly_published", "independently_verified", "inferred_unverified", "unknown"] | None = None
    email_source_url: str | None = None
    source_url: str | None = None
    source_urls: list[str] | None = None


def _decode_list(raw: str | None) -> list[str]:
    try:
        parsed = json.loads(raw or "[]")
        return [str(x) for x in parsed] if isinstance(parsed, list) else []
    except json.JSONDecodeError:
        return []


def _clean_strings(values: list[str] | None) -> list[str]:
    result: list[str] = []
    seen: set[str] = set()
    for value in values or []:
        clean = str(value or "").strip()
        if clean and clean.casefold() not in seen:
            result.append(clean)
            seen.add(clean.casefold())
    return result


def _clean_urls(values: list[str] | None, primary: str = "") -> list[str]:
    urls = _clean_strings([*(values or []), primary])
    return [url for url in urls if re.match(r"^https?://\S+$", url, re.I)]


def founder_to_dict(row: Founder) -> dict:
    return {
        "id": row.id,
        "startup_id": row.startup_id,
        "full_name": row.full_name,
        "role": row.role,
        "background": row.background,
        "experience": _decode_list(row.experience),
        "linkedin_url": row.linkedin_url,
        "profile_url": row.profile_url,
        "email": row.email,
        "email_confidence": row.email_confidence,
        "email_source_url": row.email_source_url,
        "source_url": row.source_url,
        "source_urls": _decode_list(row.source_urls),
        "created_at": iso(row.created_at),
        "updated_at": iso(row.updated_at),
    }


def startup_to_dict(row: Startup) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "website_url": row.website_url,
        "sector": row.sector,
        "stage": row.stage,
        "city": row.city,
        "hiring_status": row.hiring_status,
        "target_roles": _decode_list(row.target_roles),
        "tech_stack": _decode_list(row.tech_stack),
        "summary": row.summary,
        "hook": row.hook,
        "founder_name": row.founder_name,
        "founder_role": row.founder_role,
        "founder_email": row.founder_email,
        "founder_email_confidence": row.founder_email_confidence,
        "founder_linkedin": row.founder_linkedin,
        "source": row.source,
        "source_url": row.source_url,
        "source_urls": _decode_list(row.source_urls),
        "source_label": row.source_label,
        "industry_tags": _decode_list(row.industry_tags),
        "contact_id": row.contact_id,
        "in_contacts": bool(row.contact_id),
        "created_at": iso(row.created_at),
        "updated_at": iso(row.updated_at),
    }


def _startup_custom_fields(existing: str | None, startup: Startup) -> str:
    del existing, startup
    return "{}"


def ensure_startup_contact(db: Session, startup: Startup) -> tuple[None, bool]:
    del db
    if not startup.founder_email or startup.founder_email_confidence not in {"publicly_published", "independently_verified"}:
        raise HTTPException(status_code=409, detail="A public, sourced founder email is required for contact conversion")
    raise HTTPException(status_code=409, detail="FounderReach records are research-only; founder outreach is test-only")


@router.get("")
def list_startups(
    q: str = Query(default=""),
    sector: str = Query(default=""),
    stage: str = Query(default=""),
    city: str = Query(default=""),
    hiring_status: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=100, ge=1, le=250),
    sort_by: Literal["name", "city", "sector", "stage", "created_at"] = Query(default="name"),
    sort_dir: Literal["asc", "desc"] = Query(default="asc"),
    db: Session = Depends(get_db),
):
    rows = db.query(Startup).all()
    all_sectors = sorted({r.sector for r in rows if r.sector})
    all_stages = sorted({r.stage for r in rows if r.stage})
    all_cities = sorted({r.city for r in rows if r.city})

    q_lower = q.strip().lower()
    filtered: list[dict] = []
    for row in rows:
        if sector and row.sector.lower() != sector.strip().lower():
            continue
        if stage and row.stage.lower() != stage.strip().lower():
            continue
        if city and row.city.lower() != city.strip().lower():
            continue
        if hiring_status and row.hiring_status.lower() != hiring_status.strip().lower():
            continue
        if q_lower:
            haystack = " ".join(
                [
                    row.name,
                    row.sector,
                    row.stage,
                    row.city,
                    row.summary,
                    row.hook,
                    row.founder_name,
                    " ".join(_decode_list(row.tech_stack)),
                    " ".join(_decode_list(row.target_roles)),
                ]
            ).lower()
            if q_lower not in haystack:
                continue
        filtered.append(startup_to_dict(row))

    filtered.sort(key=lambda item: str(item.get(sort_by) or "").casefold(), reverse=sort_dir == "desc")
    total = len(filtered)
    start = (page - 1) * page_size
    return {
        "items": filtered[start : start + page_size],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_all": len(rows),
        "sectors": all_sectors,
        "stages": all_stages,
        "cities": all_cities,
    }


@router.post("")
def create_startup(payload: StartupCreate, db: Session = Depends(get_db)):
    source_url = payload.source_url.strip()
    if not payload.name.strip():
        raise HTTPException(status_code=422, detail="Startup name is required")
    if not re.match(r"^https?://\S+$", source_url, re.I):
        raise HTTPException(status_code=422, detail="A public source_url is required for a researched startup")
    if db.query(Startup).filter(Startup.name.ilike(payload.name.strip())).first():
        raise HTTPException(status_code=409, detail="A startup with this name already exists")
    email = (payload.founder_email or "").strip().lower() or None
    if email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        raise HTTPException(status_code=422, detail="founder_email must be a valid email or empty")
    if email and payload.founder_email_confidence in {"publicly_published", "independently_verified"} and not _clean_urls(payload.source_urls, source_url):
        raise HTTPException(status_code=422, detail="A source URL is required for a published or verified founder email")
    row = Startup(
        name=payload.name.strip(),
        website_url=payload.website_url.strip(),
        sector=payload.sector.strip(),
        stage=payload.stage.strip(),
        city=payload.city.strip(),
        hiring_status=payload.hiring_status.strip(),
        target_roles=json.dumps([r.strip() for r in payload.target_roles if r.strip()]),
        tech_stack=json.dumps([t.strip() for t in payload.tech_stack if t.strip()]),
        summary=payload.summary.strip(),
        hook=payload.hook.strip(),
        founder_name=payload.founder_name.strip(),
        founder_role=payload.founder_role.strip() or "Founder",
        founder_email=email,
        founder_linkedin=payload.founder_linkedin.strip(),
        founder_email_confidence=payload.founder_email_confidence if email else "unknown",
        source="manual",
        source_url=source_url,
        source_urls=json.dumps(_clean_urls(payload.source_urls, source_url)),
        source_label=payload.source_label.strip() or "Manual entry",
        industry_tags=json.dumps(_clean_strings(payload.industry_tags)),
    )
    db.add(row)
    db.flush()
    if payload.founder_name.strip():
        founder = Founder(
            startup_id=row.id,
            full_name=payload.founder_name.strip(),
            role=payload.founder_role.strip() or "Founder",
            linkedin_url=payload.founder_linkedin.strip() or None,
            email=email,
            email_confidence=payload.founder_email_confidence if email else "unknown",
            source_url=source_url,
            source_urls=json.dumps(_clean_urls(payload.source_urls, source_url)),
        )
        db.add(founder)
    emit_event(db, "startup.created", entity_type="startup", entity_id=row.id, payload={"name": row.name})
    db.commit()
    db.refresh(row)
    return startup_to_dict(row)


@router.post("/seed")
def seed_curated_startups(db: Session = Depends(get_db)):
    # Remove legacy demo/stub curated rows so re-seeding populates verified startups & founders cleanly.
    legacy_demo_rows = db.query(Startup).filter(
        Startup.source == "curated_seed",
        (Startup.website_url.ilike("%.example.test%"))
        | (Startup.founder_email.ilike("%.example.test%"))
        | ((Startup.sector == "Unknown") & (Startup.city == "Unknown")),
    ).all()
    removed_legacy = 0
    for legacy in legacy_demo_rows:
        match_ids = [row[0] for row in db.query(FounderMatch.id).filter(FounderMatch.startup_id == legacy.id).all()]
        if match_ids:
            db.query(OutreachStatusEvent).filter(OutreachStatusEvent.match_id.in_(match_ids)).delete(synchronize_session=False)
        db.query(FounderOutreachDraft).filter(FounderOutreachDraft.startup_id == legacy.id).delete(synchronize_session=False)
        db.query(FounderMatch).filter(FounderMatch.startup_id == legacy.id).delete(synchronize_session=False)
        db.query(Founder).filter(Founder.startup_id == legacy.id).delete(synchronize_session=False)
        db.delete(legacy)
        removed_legacy += 1
    if removed_legacy:
        db.flush()
    existing_names = {row[0].strip().casefold() for row in db.query(Startup.name).all() if row[0]}
    added = 0
    founders_added = 0
    for item in CURATED_INDIAN_STARTUPS:
        if item["name"].strip().casefold() in existing_names:
            continue
        founders_spec = list(item.get("founders") or [])
        lead_founder = founders_spec[0] if founders_spec else {}
        lead_name = str(lead_founder.get("full_name") or item.get("founder_name") or "").strip()
        lead_role = str(lead_founder.get("role") or item.get("founder_role") or "Founder").strip()
        lead_email = lead_founder.get("email") or item.get("founder_email")
        lead_conf = str(lead_founder.get("email_confidence") or item.get("founder_email_confidence") or "unknown")
        startup = Startup(
            name=item["name"],
            website_url=item.get("website_url", ""),
            sector=item.get("sector", "Unknown"),
            stage=item.get("stage", "Unknown"),
            city=item.get("city", "Unknown"),
            hiring_status=item.get("hiring_status", "Unknown"),
            target_roles=json.dumps(item.get("target_roles") or []),
            tech_stack=json.dumps(item.get("tech_stack") or []),
            summary=item.get("summary", ""),
            hook=item.get("hook", ""),
            founder_name=lead_name,
            founder_role=lead_role,
            founder_email=lead_email,
            founder_linkedin=str(lead_founder.get("linkedin_url") or item.get("founder_linkedin") or ""),
            founder_email_confidence=lead_conf,
            source="curated_seed",
            source_url=item.get("source_url", ""),
            source_urls=json.dumps(item.get("source_urls") or []),
            source_label=item.get("source_label", "Verified public directory"),
            industry_tags=json.dumps(item.get("industry_tags") or []),
        )
        db.add(startup)
        db.flush()
        for f_item in founders_spec:
            f_name = str(f_item.get("full_name") or "").strip()
            if not f_name:
                continue
            db.add(
                Founder(
                    startup_id=startup.id,
                    full_name=f_name,
                    role=str(f_item.get("role") or "Founder").strip(),
                    background=str(f_item.get("background") or "").strip(),
                    linkedin_url=f_item.get("linkedin_url") or None,
                    profile_url=f_item.get("profile_url") or None,
                    email=f_item.get("email") or None,
                    email_confidence=str(f_item.get("email_confidence") or "unknown"),
                    email_source_url=f_item.get("email_source_url") or None,
                    source_url=item.get("source_url", ""),
                    source_urls=json.dumps(item.get("source_urls") or []),
                )
            )
            founders_added += 1
        added += 1
        existing_names.add(item["name"].strip().casefold())
    emit_event(
        db,
        "startups.seeded",
        payload={
            "added": added,
            "founders_added": founders_added,
            "removed_legacy_demo_rows": removed_legacy,
            "total_catalog": len(CURATED_INDIAN_STARTUPS),
        },
    )
    db.commit()
    total = db.query(Startup).count()
    return {
        "added": added,
        "founders_added": founders_added,
        "removed_legacy": removed_legacy,
        "existing": total - added,
        "total": total,
    }


@router.get("/founders")
def list_founders(
    q: str = Query(default=""),
    startup_id: str = Query(default=""),
    email_confidence: str = Query(default=""),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=100, ge=1, le=250),
    db: Session = Depends(get_db),
):
    query = db.query(Founder)
    if startup_id:
        query = query.filter(Founder.startup_id == startup_id)
    if email_confidence:
        query = query.filter(Founder.email_confidence == email_confidence)
    rows = query.order_by(Founder.full_name.asc()).all()
    startups = {row.id: row for row in db.query(Startup).all()}
    matches_by_founder: dict[str, FounderMatch] = {}
    matches_by_startup: dict[str, FounderMatch] = {}
    for m in db.query(FounderMatch).order_by(FounderMatch.score.desc()).all():
        if m.founder_id and m.founder_id not in matches_by_founder:
            matches_by_founder[m.founder_id] = m
        if m.startup_id not in matches_by_startup:
            matches_by_startup[m.startup_id] = m

    needle = q.strip().casefold()
    if needle:
        rows = [
            row
            for row in rows
            if needle
            in " ".join(
                [
                    row.full_name,
                    row.role,
                    row.background,
                    startups[row.startup_id].name if row.startup_id in startups else "",
                ]
            ).casefold()
        ]
    total = len(rows)
    offset = (page - 1) * page_size
    items = []
    for row in rows[offset : offset + page_size]:
        item = founder_to_dict(row)
        startup = startups.get(row.startup_id)
        item["startup"] = startup_to_dict(startup) if startup else None
        match = matches_by_founder.get(row.id) or matches_by_startup.get(row.startup_id)
        if match:
            try:
                breakdown = json.loads(match.match_breakdown or "{}")
            except json.JSONDecodeError:
                breakdown = {}
            try:
                reasons = json.loads(match.reasons or "[]")
            except json.JSONDecodeError:
                reasons = []
            try:
                missing_info = json.loads(match.missing_information or "[]")
            except json.JSONDecodeError:
                missing_info = []
            item["match"] = {
                "id": match.id,
                "score": match.score,
                "tier": match.tier,
                "status": match.status,
                "reasons": reasons,
                "recommended_angle": match.recommended_angle,
                "match_breakdown": breakdown,
                "matching_skills": _decode_list(match.matching_skills),
                "matching_projects": _decode_list(match.matching_projects),
                "missing_information": missing_info,
            }
        else:
            item["match"] = None
        items.append(item)
    return {"items": items, "total": total, "page": page, "page_size": page_size}


@router.post("/import.csv")
async def import_startups_csv(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not (file.filename or "").lower().endswith(".csv"):
        raise HTTPException(status_code=415, detail="Upload a CSV file")
    raw = await file.read(5 * 1024 * 1024 + 1)
    await file.close()
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="CSV is too large (maximum 5 MB)")
    try:
        text_content = raw.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text_content))
        if not reader.fieldnames or "name" not in {name.strip().lower() for name in reader.fieldnames}:
            raise HTTPException(status_code=422, detail="CSV must include a name column")
        existing = {name.strip().casefold() for (name,) in db.query(Startup.name).all() if name}
        added = 0
        skipped = 0
        for source_row in reader:
            row = {str(key or "").strip().lower(): str(value or "").strip() for key, value in source_row.items()}
            name = row.get("name", "")
            if not name or name.casefold() in existing:
                skipped += 1
                continue
            source_url = row.get("source_url", "")
            urls = _clean_urls([part.strip() for part in row.get("source_urls", "").split("|")], source_url)
            if not urls:
                raise HTTPException(status_code=422, detail=f"Row for {name or 'startup'} is missing a valid source_url")
            email = row.get("founder_email", "").lower() or None
            confidence = row.get("founder_email_confidence", "unknown").lower()
            if confidence not in {"publicly_published", "independently_verified", "inferred_unverified", "unknown"}:
                confidence = "unknown"
            if email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
                email = None
                confidence = "unknown"
            if email and confidence in {"publicly_published", "independently_verified"} and not row.get("source_url"):
                raise HTTPException(status_code=422, detail=f"Row for {name} must include source_url for its founder email")
            startup = Startup(
                name=name,
                website_url=row.get("website_url", ""),
                sector=row.get("sector", "Unknown") or "Unknown",
                stage=row.get("stage", "Unknown") or "Unknown",
                city=row.get("city", "Unknown") or "Unknown",
                hiring_status=row.get("hiring_status", "Unknown") or "Unknown",
                target_roles=json.dumps(_clean_strings(row.get("target_roles", "").split("|"))),
                tech_stack=json.dumps(_clean_strings(row.get("tech_stack", "").split("|"))),
                summary=row.get("summary", ""),
                hook=row.get("hook", ""),
                founder_name=row.get("founder_name", ""),
                founder_role=row.get("founder_role", "Founder") or "Founder",
                founder_email=email,
                founder_email_confidence=confidence if email else "unknown",
                founder_linkedin=row.get("founder_linkedin", ""),
                source="csv_import",
                source_url=source_url,
                source_urls=json.dumps(urls),
                source_label=row.get("source_label", "CSV import"),
                industry_tags=json.dumps(_clean_strings(row.get("industry_tags", "").split("|"))),
            )
            db.add(startup)
            db.flush()
            founder_name = row.get("founder_name", "")
            if founder_name:
                db.add(Founder(
                    startup_id=startup.id,
                    full_name=founder_name,
                    role=startup.founder_role,
                    linkedin_url=startup.founder_linkedin or None,
                    email=email,
                    email_confidence=startup.founder_email_confidence,
                    email_source_url=source_url if email else None,
                    source_url=source_url,
                    source_urls=json.dumps(urls),
                ))
            existing.add(name.casefold())
            added += 1
        emit_event(db, "startups.csv_imported", payload={"added": added, "skipped": skipped})
        db.commit()
        return {"added": added, "skipped": skipped}
    except UnicodeDecodeError as exc:
        db.rollback()
        raise HTTPException(status_code=422, detail="CSV must be UTF-8 encoded") from exc
    except Exception:
        db.rollback()
        raise


@router.get("/export.csv")
def export_startups_csv(db: Session = Depends(get_db)):
    output = io.StringIO()
    columns = [
        "name", "website_url", "sector", "stage", "city", "hiring_status", "target_roles", "tech_stack",
        "summary", "founder_name", "founder_role", "founder_email", "founder_email_confidence",
        "founder_linkedin", "source_url", "source_urls", "source_label", "industry_tags",
    ]
    writer = csv.DictWriter(output, fieldnames=columns)
    writer.writeheader()
    for startup in db.query(Startup).order_by(Startup.name.asc()).all():
        writer.writerow({
            "name": startup.name,
            "website_url": startup.website_url,
            "sector": startup.sector,
            "stage": startup.stage,
            "city": startup.city,
            "hiring_status": startup.hiring_status,
            "target_roles": "|".join(_decode_list(startup.target_roles)),
            "tech_stack": "|".join(_decode_list(startup.tech_stack)),
            "summary": startup.summary,
            "founder_name": startup.founder_name,
            "founder_role": startup.founder_role,
            "founder_email": startup.founder_email or "",
            "founder_email_confidence": startup.founder_email_confidence,
            "founder_linkedin": startup.founder_linkedin,
            "source_url": startup.source_url,
            "source_urls": "|".join(_decode_list(startup.source_urls)),
            "source_label": startup.source_label,
            "industry_tags": "|".join(_decode_list(startup.industry_tags)),
        })
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=founderreach-startups.csv"},
    )


@router.post("/{startup_id}/founders")
def create_founder(startup_id: str, payload: FounderCreate, db: Session = Depends(get_db)):
    startup = db.get(Startup, startup_id)
    if not startup:
        raise HTTPException(status_code=404, detail="startup not found")
    email = (payload.email or "").strip().lower() or None
    if email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        raise HTTPException(status_code=422, detail="email must be valid or empty")
    if not payload.full_name.strip() or not _clean_urls(payload.source_urls, payload.source_url):
        raise HTTPException(status_code=422, detail="Founder name and public source URL are required")
    if email and payload.email_confidence in {"publicly_published", "independently_verified"} and not _clean_urls([], payload.email_source_url or ""):
        raise HTTPException(status_code=422, detail="A source URL is required for a published or verified founder email")
    source_urls = _clean_urls(payload.source_urls, payload.source_url)
    founder = Founder(
        startup_id=startup_id,
        full_name=payload.full_name.strip(),
        role=payload.role.strip() or "Founder",
        background=payload.background.strip(),
        experience=json.dumps(_clean_strings(payload.experience)),
        linkedin_url=payload.linkedin_url.strip() if payload.linkedin_url else None,
        profile_url=payload.profile_url.strip() if payload.profile_url else None,
        email=email,
        email_confidence=payload.email_confidence if email else "unknown",
        email_source_url=payload.email_source_url.strip() if payload.email_source_url else None,
        source_url=payload.source_url.strip(),
        source_urls=json.dumps(source_urls),
    )
    db.add(founder)
    db.commit()
    db.refresh(founder)
    return founder_to_dict(founder)


@router.patch("/founders/{founder_id}")
def update_founder(founder_id: str, payload: FounderPatch, db: Session = Depends(get_db)):
    founder = db.get(Founder, founder_id)
    if not founder:
        raise HTTPException(status_code=404, detail="founder not found")
    values = payload.model_dump(exclude_unset=True)
    email_value = values.get("email", founder.email)
    email = (email_value or "").strip().lower() or None
    if email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        raise HTTPException(status_code=422, detail="email must be valid or empty")
    for field in ("full_name", "role", "background", "linkedin_url", "profile_url", "email", "email_confidence", "email_source_url", "source_url"):
        if field not in values:
            continue
        value = email if field == "email" else values[field]
        setattr(founder, field, value.strip() if isinstance(value, str) else value)
    if "experience" in values:
        founder.experience = json.dumps(_clean_strings(values["experience"]))
    if "source_urls" in values:
        founder.source_urls = json.dumps(_clean_urls(values["source_urls"], founder.source_url))
    if not founder.email:
        founder.email_confidence = "unknown"
    db.commit()
    db.refresh(founder)
    return founder_to_dict(founder)


@router.delete("/founders/{founder_id}")
def delete_founder(founder_id: str, db: Session = Depends(get_db)):
    founder = db.get(Founder, founder_id)
    if not founder:
        raise HTTPException(status_code=404, detail="founder not found")
    db.query(FounderOutreachDraft).filter(FounderOutreachDraft.founder_id == founder_id).delete(synchronize_session=False)
    db.query(FounderMatch).filter(FounderMatch.founder_id == founder_id).update({FounderMatch.founder_id: None})
    db.delete(founder)
    db.commit()
    return {"deleted": True, "id": founder_id}


@router.post("/{startup_id}/to-contact")
def convert_startup_to_contact(startup_id: str, db: Session = Depends(get_db)):
    startup = db.get(Startup, startup_id)
    if not startup:
        raise HTTPException(status_code=404, detail="startup not found")
    return ensure_startup_contact(db, startup)


@router.delete("/{startup_id}")
def delete_startup(startup_id: str, db: Session = Depends(get_db)):
    startup = db.get(Startup, startup_id)
    if not startup:
        raise HTTPException(status_code=404, detail="startup not found")
    match_ids = [row[0] for row in db.query(FounderMatch.id).filter(FounderMatch.startup_id == startup.id).all()]
    if match_ids:
        db.query(OutreachStatusEvent).filter(OutreachStatusEvent.match_id.in_(match_ids)).delete(synchronize_session=False)
    db.query(FounderOutreachDraft).filter(FounderOutreachDraft.startup_id == startup.id).delete(synchronize_session=False)
    db.query(FounderMatch).filter(FounderMatch.startup_id == startup.id).delete(synchronize_session=False)
    db.query(Founder).filter(Founder.startup_id == startup.id).delete(synchronize_session=False)
    db.delete(startup)
    emit_event(db, "startup.deleted", entity_type="startup", entity_id=startup_id)
    db.commit()
    return {"deleted": True, "id": startup_id}
