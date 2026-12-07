from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.models import Founder, FounderMatch, FounderOutreachDraft, Startup, TestOutboxEmail
from app.db.session import get_db
from app.profile.router import _completeness, get_or_create_profile

router = APIRouter(prefix="/api/overview", tags=["overview"])

PIPELINE_STATUSES = (
    "discovered",
    "matched",
    "drafted",
    "reviewed",
    "test_sent",
    "contacted",
    "replied",
    "follow_up_required",
    "closed",
)


@router.get("/metrics")
def get_overview_metrics(db: Session = Depends(get_db)):
    profile = get_or_create_profile(db)
    profile_completion, _missing = _completeness(profile)
    total_startups = db.query(Startup).count()
    total_founders = db.query(Founder).count()

    matches = db.query(FounderMatch).filter(FounderMatch.profile_id == profile.id).all()
    high_match_founders = sum(1 for m in matches if m.score >= 70)

    emails_drafted = db.query(FounderOutreachDraft).count()
    emails_reviewed = db.query(FounderOutreachDraft).filter(FounderOutreachDraft.reviewed.is_(True)).count()
    test_sends = db.query(TestOutboxEmail).filter(TestOutboxEmail.source != "canary").count()

    pipeline: dict[str, int] = {status: 0 for status in PIPELINE_STATUSES}
    matched_startup_ids = set()
    for m in matches:
        matched_startup_ids.add(m.startup_id)
        if m.status in pipeline:
            pipeline[m.status] += 1
        elif m.status in {"new", "shortlisted"}:
            pipeline["matched"] += 1
        elif m.status == "dismissed":
            pipeline["closed"] += 1

    # Startups/founders not yet scored into founder_matches count under "discovered"
    unscored_founders = (
        db.query(Founder).filter(~Founder.startup_id.in_(matched_startup_ids)).count()
        if matched_startup_ids
        else total_founders
    )
    unscored_startups_without_founder = 0
    if total_founders == 0 and total_startups > 0 and not matched_startup_ids:
        unscored_startups_without_founder = total_startups
    pipeline["discovered"] += unscored_founders + unscored_startups_without_founder

    return {
        "total_startups": total_startups,
        "total_founders": total_founders,
        "profile_completion": profile_completion,
        "high_match_founders": high_match_founders,
        "emails_drafted": emails_drafted,
        "emails_reviewed": emails_reviewed,
        "test_sends": test_sends,
        "outreach_pipeline": pipeline,
    }
