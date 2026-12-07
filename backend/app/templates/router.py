from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.audit.service import emit_event
from app.core.time import iso
from app.db.models import Draft, Template
from app.db.session import get_db

router = APIRouter(prefix="/api/templates", tags=["templates"])


class TemplateCreate(BaseModel):
    name: str
    subject_template: str | None = None
    body_template: str | None = None
    draft_id: str | None = None


def template_to_dict(row: Template) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "subject_template": row.subject_template,
        "body_template": row.body_template,
        "created_at": iso(row.created_at),
    }


@router.get("")
def list_templates(db: Session = Depends(get_db)):
    rows = db.query(Template).order_by(Template.created_at.asc()).all()
    return {"items": [template_to_dict(row) for row in rows], "total": len(rows)}


@router.post("")
def create_template(payload: TemplateCreate, db: Session = Depends(get_db)):
    subject = payload.subject_template
    body = payload.body_template
    if payload.draft_id:
        draft = db.get(Draft, payload.draft_id)
        if not draft:
            raise HTTPException(status_code=404, detail="draft not found")
        if not draft.approved:
            raise HTTPException(status_code=400, detail="draft must be approved")
        subject = draft.subject
        body = draft.body
    if not subject or not body:
        raise HTTPException(status_code=400, detail="subject_template and body_template are required")
    row = Template(
        name=payload.name.strip(),
        subject_template=subject,
        body_template=body,
    )
    db.add(row)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="template name already exists") from exc
    emit_event(db, "template.created", entity_type="template", entity_id=row.id, payload={"name": row.name})
    db.commit()
    return template_to_dict(row)


STARTER_FOUNDER_TEMPLATES = [
    {
        "name": "Cold Engineering Internship Pitch",
        "subject_template": "Engineering intern note for {{business_name}}",
        "body_template": (
            "Hi {{first_name}},\n\n"
            "Following {{business_name}}'s work in {{niche}} caught my eye, especially {{personalization}}.\n\n"
            "I am a CS student building with Python, FastAPI, React, and TypeScript, and I would love to help your team ship product features over a 3-to-6 month internship.\n\n"
            "Would you be open to a quick 10-minute chat this week?"
        ),
    },
    {
        "name": "Product & Founding Intern Note",
        "subject_template": "Keen to help build {{business_name}}",
        "body_template": (
            "Hi {{first_name}},\n\n"
            "I noticed what your team at {{business_name}} is building in {{niche}} ({{stage}}).\n\n"
            "I enjoy working directly with founders across user research, frontend polish, and shipping fast releases. Happy to tackle a short starter project if helpful.\n\n"
            "Would you be open to two times this week for a brief chat?"
        ),
    },
    {
        "name": "Follow-Up: Trial Task Offer",
        "subject_template": "Quick follow-up — {{business_name}}",
        "body_template": (
            "Hi {{first_name}},\n\n"
            "Sharing a quick follow-up on my earlier internship note for {{business_name}}. "
            "Happy to build a small prototype or fix a starter bug to show how I work before jumping on a call.\n\n"
            "Let me know if that sounds useful."
        ),
    },
]


@router.post("/seed")
def seed_starter_templates(db: Session = Depends(get_db)):
    existing = {row[0].lower() for row in db.query(Template.name).all()}
    added = 0
    for item in STARTER_FOUNDER_TEMPLATES:
        if item["name"].lower() in existing:
            continue
        db.add(
            Template(
                name=item["name"],
                subject_template=item["subject_template"],
                body_template=item["body_template"],
            )
        )
        added += 1
        existing.add(item["name"].lower())
    emit_event(db, "templates.seeded", payload={"added": added})
    db.commit()
    return {"added": added, "total": db.query(Template).count()}
