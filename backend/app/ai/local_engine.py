from __future__ import annotations

import json
import re
from typing import Any

from app.ai.prompts import SenderProfile
from app.ai.schema import DraftSuggestion
from app.db.models import Contact, Draft


def _contact_fields(contact: Contact | None) -> dict[str, Any]:
    if contact is None or not contact.custom_fields:
        return {}
    try:
        parsed = json.loads(contact.custom_fields)
        return parsed if isinstance(parsed, dict) else {}
    except json.JSONDecodeError:
        return {}


def _display_name(contact: Contact | None) -> str:
    if contact is None:
        return "there"
    name = (contact.creator_name or "").strip()
    if name:
        return name.split()[0]
    if contact.business_name:
        return f"{contact.business_name.strip()} team"
    return "there"


def _full_recipient_label(contact: Contact | None) -> str:
    if contact is None:
        return "your team"
    return (contact.business_name or contact.creator_name or "your team").strip()


def _offer_text(profile: SenderProfile | None, campaign_context: str = "") -> str:
    offer = (profile.sender_offer if profile else "") or campaign_context or ""
    offer = " ".join(offer.split()).strip()
    if offer:
        return offer.rstrip(".")
    role = (profile.sender_role if profile else "") or "software engineering intern"
    return f"shipping production backend and frontend features cleanly as a {role}"


def _signature_text(profile: SenderProfile | None) -> str:
    sig = (profile.sender_signature if profile else "") or ""
    if sig.strip():
        return sig.strip()
    name = (profile.sender_name if profile else "") or "Your Name"
    return f"Best regards,\n{name}"


def local_cold_draft(
    contact: Contact,
    profile: SenderProfile | None = None,
    *,
    campaign_context: str = "",
    tone: str = "Concise & Technical",
    length: str = "medium",
    instruction: str | None = None,
) -> DraftSuggestion:
    first_name = _display_name(contact)
    company = (contact.business_name or "").strip() or "your team"
    sector = (contact.lead_category or "").strip()
    hook = " ".join((contact.personalization or contact.notes or "").split()).strip()
    fields = _contact_fields(contact)
    stage = str(fields.get("stage") or "").strip()
    stack = str(fields.get("tech_stack") or "").strip()
    target_roles = str(fields.get("target_roles") or "").strip()

    sender_role = (profile.sender_role if profile else "") or "Software Engineering Intern"
    offer = _offer_text(profile, campaign_context)
    signature = _signature_text(profile)

    opener_context = ""
    if hook:
        opener_context = f"I noticed {company}'s work on {hook.rstrip('.')}."
    elif sector and stage:
        opener_context = f"Following {company}'s progress in {sector} ({stage}) caught my attention."
    elif sector:
        opener_context = f"Following {company}'s work in {sector} stood out to me."
    elif contact.business_name:
        opener_context = f"I have been following {company}'s product direction closely."
    else:
        opener_context = "I came across your work and wanted to introduce myself briefly."

    role_line = f"I am writing regarding {target_roles or 'an internship or early-career role'} as a {sender_role}."
    proof_line = f"Recently, I focused on {offer}."
    if stack:
        proof_line += f" My background aligns closely with {stack}."
    if instruction and instruction.strip():
        clean_instruction = " ".join(instruction.split())[:220].rstrip(".")
        proof_line += f" Specifically, {clean_instruction}."

    if length == "short":
        paragraphs = [
            f"Hi {first_name},",
            f"{opener_context} {proof_line}",
            "Would you be open to a quick 10-minute chat this week? Please share two times that suit you.",
            signature,
        ]
    elif length == "long":
        paragraphs = [
            f"Hi {first_name},",
            f"{opener_context} {role_line}",
            f"{proof_line} Having shipped end-to-end projects under tight deadlines, I enjoy taking ambiguous engineering tasks from prototype to tested release.",
            "If your team could use extra hands right now, I would welcome a short conversation—please share two times that work for you.",
            signature,
        ]
    else:
        paragraphs = [
            f"Hi {first_name},",
            f"{opener_context} {role_line}",
            proof_line,
            "Would you be open to sharing two times for a brief 10-minute conversation this week?",
            signature,
        ]

    subject_base = f"{sender_role} intern note for {company}" if contact.business_name else f"Quick internship note for {first_name}"
    if tone.lower().startswith("friendly"):
        subject_base = f"Hello {first_name} — keen to build at {company}" if contact.business_name else f"Hello {first_name} — quick note"
    elif tone.lower().startswith("direct"):
        subject_base = f"{company}: {sender_role} contribution" if contact.business_name else f"{sender_role}: quick contribution note"

    warnings = ["Generated locally using deterministic founder-outreach engine (no API key required)."]
    return DraftSuggestion(
        subject=subject_base[:60],
        body="\n\n".join(part for part in paragraphs if part),
        warnings=warnings,
    )


def local_subject_variants(draft: Draft, contact: Contact | None = None) -> list[str]:
    company = ((contact.business_name if contact else "") or "").strip() or "your team"
    first = _display_name(contact)
    sector = ((contact.lead_category if contact else "") or "").strip()
    candidates = [
        f"Internship note for {company} ({first})",
        f"{sector or 'Engineering'} proof-of-work for {company}",
        f"Quick question on joining {company}'s build",
    ]
    base = (draft.subject or "").strip()
    cleaned: list[str] = []
    for item in candidates:
        trimmed = " ".join(item.split())[:60]
        if trimmed and trimmed != base and trimmed not in cleaned:
            cleaned.append(trimmed)
    while len(cleaned) < 3:
        cleaned.append(f"Founder note #{len(cleaned) + 1} for {company}"[:60])
    return cleaned[:3]


def local_campaign_steps(
    goal: str,
    sender_name: str = "",
    sender_role: str = "",
    sender_offer: str = "",
) -> dict[str, dict[str, str]]:
    role = (sender_role or "").strip() or "Software Engineering Intern"
    offer = (sender_offer or "").strip() or (goal or "").strip() or "shipping tested full-stack features quickly"
    name = (sender_name or "").strip() or "Best regards"
    return {
        "step_1": {
            "subject": f"{role} note for {{{{business_name}}}}",
            "body": (
                "Hi {{first_name}},\n\n"
                "Following {{business_name}}'s recent work in {{niche}} caught my attention. "
                f"I am a student builder focused on {offer.rstrip('.')}.\n\n"
                "Would you be open to sharing two times for a brief 10-minute chat this week?\n\n"
                f"{name}"
            ),
            "purpose": "Initial founder introduction with proof-of-work angle",
        },
        "step_2": {
            "subject": "Quick follow-up — {{business_name}}",
            "body": (
                "Hi {{first_name}},\n\n"
                "Following up briefly on my earlier note regarding an engineering internship with {{business_name}}. "
                "Happy to share a short walkthrough or complete a small trial task tailored to your roadmap.\n\n"
                "Let me know if there is someone else on the team I should speak with.\n\n"
                f"{name}"
            ),
            "purpose": "Value-add follow-up offering concrete trial task (3 days later)",
        },
        "step_3": {
            "subject": "Closing the loop for {{business_name}}",
            "body": (
                "Hi {{first_name}},\n\n"
                "I know things move fast at {{business_name}}, so I will close the loop here for now. "
                "If hiring opens up later this semester, I would love to stay on your radar.\n\n"
                f"Wishing the team a strong quarter ahead,\n{name}"
            ),
            "purpose": "Polite breakup keeping the door open (6 days later)",
        },
    }


def local_followup_copy(
    contact: Contact,
    sequence_num: int,
    profile: SenderProfile | None = None,
    campaign_context: str = "",
) -> tuple[str, str]:
    first = _display_name(contact)
    company = _full_recipient_label(contact)
    offer = _offer_text(profile, campaign_context)
    signature = _signature_text(profile)
    if sequence_num <= 2:
        subject = f"Quick follow-up for {first} at {company}"[:60]
        body = (
            f"Hi {first},\n\n"
            f"Following up briefly on my earlier note to {company}. Since I am focused on {offer}, "
            "I would be glad to share a short code sample or tackle a small starter issue for your team.\n\n"
            "Would you be open to sharing two times that work this week?\n\n"
            f"{signature}"
        )
    else:
        subject = f"Closing the loop — {company}"[:60]
        body = (
            f"Hi {first},\n\n"
            f"I will close the loop here so I do not crowd your inbox. If {company} brings on interns later this term, "
            "I would love to send over an updated project note.\n\n"
            f"{signature}"
        )
    return subject, body


def local_conversation_reply(
    contact: Contact,
    messages: list[Any],
    profile: SenderProfile | None = None,
    instruction: str | None = None,
    offer_ref: str = "",
) -> dict[str, str]:
    first = _display_name(contact)
    company = _full_recipient_label(contact)
    latest = ""
    reply_subject = f"Re: connecting with {company}"
    for msg in reversed(messages):
        subj = getattr(msg, "subject", None) or ""
        if subj.strip() and reply_subject.startswith("Re: connecting"):
            reply_subject = subj if subj.lower().startswith("re:") else f"Re: {subj}"
        if getattr(msg, "direction", "") == "inbound" and not latest:
            latest = getattr(msg, "body", "") or ""
            break
    if not latest and messages:
        latest = getattr(messages[-1], "body", "") or ""
    lowered = latest.lower()
    offer = offer_ref or _offer_text(profile)
    signature = _signature_text(profile)

    if any(word in lowered for word in ("github", "portfolio", "project", "built", "sample", "work")):
        middle = (
            f"Thanks for asking, {first}. I highlighted the most relevant build tied to {offer.rstrip('.')}, "
            "and I am happy to walk through architecture trade-offs or deploy logs live."
        )
        cta = "Would Tuesday or Thursday work for a 15-minute walkthrough?"
        summary = "Answered request for project details with clear meeting CTA."
    elif any(word in lowered for word in ("when", "available", "start", "duration", "stipend", "remote", "location")):
        middle = (
            f"Thanks for the reply, {first}. I can start right away for a full-time 3-to-6 month internship "
            "and can work flexibly with your core team schedule."
        )
        cta = "Could we pick two times this week to align on expectations and next steps?"
        summary = "Clarified internship availability and suggested next steps."
    elif any(word in lowered for word in ("not hiring", "later", "busy", "bandwidth", "tight")):
        middle = (
            f"Completely understood, {first}—early-stage bandwidth is precious. "
            "Thanks for letting me know directly, and feel free to keep my note handy whenever roadmap capacity opens."
        )
        cta = "Would you like me to follow back up in a month?"
        summary = "Acknowledged bandwidth respectfully while keeping the door open."
    else:
        extra = f" Note incorporated: {' '.join(instruction.split())[:160]}." if instruction else ""
        middle = (
            f"Thanks for getting back to me, {first}.{extra} "
            f"Based on your response, I can focus immediately on {offer.rstrip('.')} for {company}."
        )
        cta = "Would you be open to sharing two times that suit you for a short conversation?"
        summary = "Generated concise founder reply grounded in thread history (local mode)."

    return {
        "subject": reply_subject[:120],
        "body": f"Hi {first},\n\n{middle}\n\n{cta}\n\n{signature}",
        "reasoning_summary": summary,
        "provider": "local",
        "model": "deterministic-local-v1",
    }


def local_classify_reply_intent(subject: str, snippet: str) -> str:
    text = f"{subject or ''} {snippet or ''}".lower()
    if any(cue in text for cue in ("unsubscribe", "remove me", "do not email", "don't email", "stop emailing")):
        return "unsubscribe"
    if any(cue in text for cue in ("undeliverable", "delivery status notification", "address not found", "mail delivery failed")):
        return "bounce"
    if any(cue in text for cue in ("out of office", "automatic reply", "vacation responder", "auto-generated")):
        return "auto_reply"
    if any(cue in text for cue in ("not interested", "no thanks", "not hiring right now", "not looking", "stop spamming", "do not contact")):
        return "negative_no"
    if any(cue in text for cue in ("already use", "what makes", "why should", "too busy", "concern", "doubt", "budget")):
        return "objection"
    if any(cue in text for cue in ("interested", "sounds good", "sounds great", "let's talk", "lets talk", "tell me more", "send your", "available", "chat this week", "schedule")):
        return "positive_interest"
    if "?" in text or any(cue in text for cue in ("could you share", "can you share", "when can you", "which stack", "github")):
        return "question"
    return "unknown"


def local_enrich_contact(contact: Contact) -> str | None:
    if contact.personalization:
        return None
    fields = _contact_fields(contact)
    company = (contact.business_name or "").strip()
    sector = (contact.lead_category or "").strip()
    stage = str(fields.get("stage") or "").strip()
    city = str(fields.get("city") or "").strip()
    parts = [p for p in (company, sector, stage, city) if p]
    if not parts and contact.website_url:
        return f"Startup founder reachable via {contact.website_url}."
    if not parts:
        return None
    return f"Founder contact at {', '.join(parts)}."
