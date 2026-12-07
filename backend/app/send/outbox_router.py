from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.audit.service import emit_event
from app.core.time import iso
from app.db.models import TestOutboxEmail
from app.db.session import get_db

router = APIRouter(prefix="/api/send/outbox", tags=["outbox"])


def outbox_to_dict(row: TestOutboxEmail) -> dict:
    return {
        "id": row.id,
        "sender": row.sender,
        "recipient": row.recipient,
        "subject": row.subject,
        "body": row.body,
        "source": row.source,
        "contact_id": row.contact_id,
        "draft_id": row.draft_id,
        "queue_id": row.queue_id,
        "provider_msg_id": row.provider_msg_id,
        "status": row.status,
        "created_at": iso(row.created_at),
    }


@router.get("")
def list_test_outbox(
    limit: int = Query(default=100, ge=1, le=500),
    contact_id: str | None = None,
    source: str | None = None,
    db: Session = Depends(get_db),
):
    query = db.query(TestOutboxEmail)
    if contact_id:
        query = query.filter(TestOutboxEmail.contact_id == contact_id)
    if source:
        query = query.filter(TestOutboxEmail.source == source)
    rows = query.order_by(TestOutboxEmail.created_at.desc()).limit(limit).all()
    return {"items": [outbox_to_dict(row) for row in rows], "total": len(rows)}


@router.delete("")
def clear_test_outbox(db: Session = Depends(get_db)):
    deleted = db.query(TestOutboxEmail).delete(synchronize_session=False)
    emit_event(db, "outbox.cleared", payload={"cleared": int(deleted or 0)})
    db.commit()
    return {"cleared": int(deleted or 0)}
