from __future__ import annotations

import json
import re

from sqlalchemy.orm import Session

from app.db.models import Founder, FounderMatch, Startup, StudentProfile


SKILL_ALIASES = {
    "py": "python", "postgres": "postgresql", "psql": "postgresql", "ts": "typescript",
    "js": "javascript", "react.js": "react", "reactjs": "react", "next": "nextjs",
    "next.js": "nextjs", "node": "nodejs", "node.js": "nodejs", "ml": "ai", "llm": "ai",
    "genai": "ai", "k8s": "kubernetes",
}
STOP_WORDS = {
    "and", "the", "for", "with", "from", "your", "our", "their", "this", "that", "into",
    "team", "company", "startup", "platform", "product", "work", "role", "roles", "engineer",
    "engineering", "developer", "developers", "intern", "internship", "software", "experience",
    "building", "build", "using", "based", "help", "helps", "india", "early", "stage",
}


def _decode(raw: str | None, fallback: object) -> object:
    try:
        return json.loads(raw or "")
    except (json.JSONDecodeError, TypeError):
        return fallback


def _strings(raw: str | None) -> list[str]:
    parsed = _decode(raw, [])
    if not isinstance(parsed, list):
        return []
    return [str(item).strip() for item in parsed if str(item).strip()]


def _projects(raw: str | None) -> list[dict[str, str]]:
    parsed = _decode(raw, [])
    result: list[dict[str, str]] = []
    if not isinstance(parsed, list):
        return result
    for item in parsed:
        if isinstance(item, dict):
            title = str(item.get("title") or "").strip()
            summary = str(item.get("summary") or "").strip()
        else:
            title, summary = str(item).strip(), ""
        if title or summary:
            result.append({"title": title, "summary": summary})
    return result


def _norm(value: str) -> str:
    cleaned = re.sub(r"[^a-z0-9+.#]+", "", (value or "").strip().lower())
    return SKILL_ALIASES.get(cleaned, cleaned)


def _tokens(value: str) -> set[str]:
    words = re.findall(r"[a-z0-9+#.]{2,}", (value or "").lower())
    return {SKILL_ALIASES.get(word, word) for word in words if word not in STOP_WORDS}


def _component(score: int, maximum: int, matched: list[str] | None = None) -> dict:
    return {"score": max(0, min(maximum, int(score))), "max": maximum, "matched": matched or []}


def compute_match_score(profile: StudentProfile, startup: Startup) -> dict:
    skills = _strings(profile.skills)
    startup_stack = _strings(startup.tech_stack)
    normalized_skills = {_norm(skill): skill for skill in skills if _norm(skill)}
    normalized_stack = {_norm(skill): skill for skill in startup_stack if _norm(skill)}
    matching_skills = [normalized_stack[key] for key in normalized_stack if key in normalized_skills]
    missing: list[str] = []
    if not skills:
        missing.append("candidate skills")
    if not startup_stack:
        missing.append("startup technical stack")
    skill_denom = min(len(normalized_stack), 4) if normalized_stack else 0
    skill_score = round(30 * min(len(matching_skills), skill_denom) / skill_denom) if skill_denom else 0
    breakdown = {"technical_skill_overlap": _component(skill_score, 30, matching_skills)}

    profile_projects = _projects(profile.projects)
    startup_text = " ".join([
        startup.summary or "", startup.hook or "", startup.sector or "",
        " ".join(_strings(startup.industry_tags)), " ".join(startup_stack),
        " ".join(_strings(startup.target_roles)),
    ])
    startup_keywords = _tokens(startup_text)
    project_matches: list[str] = []
    matched_project_terms: set[str] = set()
    for project in profile_projects:
        project_text = f"{project['title']} {project['summary']}"
        overlap = _tokens(project_text) & startup_keywords
        if overlap:
            project_matches.append(project["title"] or project["summary"][:80])
            matched_project_terms |= overlap
    if not profile_projects:
        missing.append("candidate projects")
    if not startup_text.strip() or not startup_keywords:
        missing.append("startup product or role details")
    project_denom = min(len(startup_keywords), 4) if startup_keywords else 0
    project_score = round(25 * min(len(matched_project_terms), project_denom) / project_denom) if project_denom else 0
    breakdown["project_relevance"] = _component(project_score, 25, project_matches)

    preferences = {
        value.casefold().strip()
        for value in [*_strings(profile.preferred_sectors), *_strings(profile.career_interests)]
        if value.strip()
    }
    preference_tokens = set().union(*(_tokens(p) for p in preferences)) if preferences else set()
    startup_industries = {value.casefold().strip() for value in [startup.sector, *_strings(startup.industry_tags)] if value.strip() and value.strip().casefold() != "unknown"}
    startup_ind_tokens = set().union(*(_tokens(ind) for ind in startup_industries)) if startup_industries else set()
    exact_industry_hits = sorted(preferences & startup_industries)
    token_industry_hits = sorted(preference_tokens & startup_ind_tokens)
    industry_hits = exact_industry_hits or token_industry_hits
    industry_score = 20 if exact_industry_hits else (min(20, len(token_industry_hits) * 14) if token_industry_hits else 0)
    if not preferences:
        missing.append("candidate industry interests")
    if not startup_industries:
        missing.append("startup industry")
    breakdown["industry_interest"] = _component(industry_score, 20, industry_hits)

    candidate_roles = [*_strings(profile.target_roles), *_strings(profile.career_interests)]
    startup_roles = _strings(startup.target_roles)
    candidate_role_tokens = set().union(*(_tokens(role) for role in candidate_roles)) if candidate_roles else set()
    required_role_tokens = set().union(*(_tokens(role) for role in startup_roles)) if startup_roles else set()
    role_hits = sorted(candidate_role_tokens & required_role_tokens)
    if not candidate_roles:
        missing.append("candidate career goals")
    if not startup_roles:
        missing.append("startup role requirements")
    role_denom = min(len(required_role_tokens), 3) if required_role_tokens else 0
    role_score = round(15 * min(len(role_hits), role_denom) / role_denom) if role_denom else 0
    breakdown["career_goal_alignment"] = _component(role_score, 15, role_hits)

    candidate_background = " ".join([
        " ".join(_strings(profile.education_history)), profile.college or "", profile.degree or "",
        " ".join(_strings(profile.experience)),
    ])
    background_tokens = _tokens(candidate_background)
    target_background = _tokens(" ".join([startup.summary or "", startup.hook or "", " ".join(startup_roles), " ".join(startup_stack)]))
    background_hits = sorted(background_tokens & target_background)
    if not candidate_background.strip():
        missing.append("candidate education and experience")
    if not (startup.summary or startup.hook or startup_roles):
        missing.append("startup background details")
    bg_denom = min(len(target_background), 4) if target_background else 0
    background_score = round(10 * min(len(background_hits), bg_denom) / bg_denom) if bg_denom else 0
    breakdown["education_experience_relevance"] = _component(background_score, 10, background_hits)

    score = sum(value["score"] for value in breakdown.values())
    tier = "high" if score >= 72 else "good" if score >= 48 else "explore"
    reasons = []
    if matching_skills:
        reasons.append(f"Technical skills overlap: {', '.join(matching_skills)}")
    if project_matches:
        reasons.append(f"Relevant project evidence: {', '.join(project_matches)}")
    if industry_hits:
        reasons.append(f"Industry interest match: {', '.join(industry_hits)}")
    if role_hits:
        reasons.append(f"Career goal overlap: {', '.join(role_hits)}")
    if background_hits:
        reasons.append(f"Education/experience relevance: {', '.join(background_hits[:5])}")
    if score == 0:
        angle = "Insufficient sourced information for a grounded personalization angle."
    else:
        evidence = matching_skills[:3] + project_matches[:1] + industry_hits[:1]
        angle = "Use only this verified profile overlap: " + ", ".join(evidence[:4]) + "."
    return {
        "score": score,
        "tier": tier,
        "reasons": reasons,
        "recommended_angle": angle,
        "breakdown": breakdown,
        "matching_skills": matching_skills,
        "matching_projects": project_matches,
        "missing_information": list(dict.fromkeys(missing)),
    }


def recompute_matches_for_profile(db: Session, profile: StudentProfile) -> list[FounderMatch]:
    startups = db.query(Startup).order_by(Startup.name.asc()).all()
    founders = db.query(Founder).order_by(Founder.full_name.asc()).all()
    founders_by_startup: dict[str, list[Founder]] = {}
    for founder in founders:
        founders_by_startup.setdefault(founder.startup_id, []).append(founder)

    existing_rows = db.query(FounderMatch).filter(FounderMatch.profile_id == profile.id).all()
    existing_by_key = {(row.startup_id, row.founder_id): row for row in existing_rows}
    updated: list[FounderMatch] = []
    active_keys: set[tuple[str, str | None]] = set()
    for startup in startups:
        detail = compute_match_score(profile, startup)
        associated_founders = founders_by_startup.get(startup.id) or [None]
        for founder in associated_founders:
            key = (startup.id, founder.id if founder else None)
            active_keys.add(key)
            row = existing_by_key.get(key)
            if row is None:
                row = FounderMatch(
                    profile_id=profile.id,
                    startup_id=startup.id,
                    founder_id=founder.id if founder else None,
                    score=detail["score"],
                    tier=detail["tier"],
                    reasons=json.dumps(detail["reasons"]),
                    recommended_angle=detail["recommended_angle"],
                    match_breakdown=json.dumps(detail["breakdown"]),
                    matching_skills=json.dumps(detail["matching_skills"]),
                    matching_projects=json.dumps(detail["matching_projects"]),
                    missing_information=json.dumps(detail["missing_information"]),
                    status="matched",
                )
                db.add(row)
            else:
                row.score = detail["score"]
                row.tier = detail["tier"]
                row.reasons = json.dumps(detail["reasons"])
                row.recommended_angle = detail["recommended_angle"]
                row.match_breakdown = json.dumps(detail["breakdown"])
                row.matching_skills = json.dumps(detail["matching_skills"])
                row.matching_projects = json.dumps(detail["matching_projects"])
                row.missing_information = json.dumps(detail["missing_information"])
                row.founder_id = founder.id if founder else None
                if row.status in {"new", "discovered"}:
                    row.status = "matched"
            updated.append(row)

    for key, row in existing_by_key.items():
        if key not in active_keys and row not in updated:
            db.delete(row)
    db.flush()
    return updated
