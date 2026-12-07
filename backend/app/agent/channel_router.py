from __future__ import annotations

import asyncio
import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Groq = None


def _create_groq_client(api_key: str):
    if Groq is not None:
        return Groq(api_key=api_key)
    from groq import Groq as _Groq

    return _Groq(api_key=api_key)

from app.db.session import SessionLocal
from app.settings.service import get_key_list


class ChannelDecision(BaseModel):
    model_config = ConfigDict(extra="forbid")

    channel: Literal["awareness", "task", "action"]
    confidence: float = Field(default=0.5, ge=0.0, le=1.0)
    routing_reason: str = ""


CHANNEL_ROUTER_SYSTEM = """You classify user messages into exactly one routing channel.
Return ONLY valid JSON: {"channel": "...", "confidence": 0.0, "routing_reason": "..."}

Classification rules:
* awareness = ANY question about campaign state, contacts, replies, stats,
  history, progress. Default to this when uncertain.
* task = find/generate/draft/search/look up something specific
* action = send/confirm/approve/suppress/cancel/activate/delete
* When uncertain between awareness and task → return awareness
* NEVER return action unless user explicitly wants to change state

Do not include markdown, explanations, or any text outside the JSON."""


def _strip_markdown_fences(raw: str) -> str:
    text = raw.strip()
    if not text.startswith("```"):
        return text
    lines = text.splitlines()
    if lines and lines[0].strip().startswith("```"):
        lines = lines[1:]
    if lines and lines[-1].strip() == "```":
        lines = lines[:-1]
    if lines and lines[0].strip().lower() == "json":
        lines = lines[1:]
    return "\n".join(lines).strip()


def _deterministic_channel(message: str) -> ChannelDecision:
    lowered = " ".join((message or "").lower().split())
    if lowered in {"yes", "confirm", "cancel", "stop", "don't send", "do not send"} or any(
        phrase in lowered
        for phrase in ("send it", "send draft", "send email", "confirm send")
    ):
        return ChannelDecision(
            channel="action",
            confidence=0.85,
            routing_reason="deterministic_zero_key_action_route",
        )
    if any(
        phrase in lowered
        for phrase in (
            "generate",
            "draft",
            "compose",
            "write a reply",
            "reply for",
            "thread",
            "conversation",
            "status of",
            "suppressed",
            "what did",
            "latest message",
            "most recent message",
        )
    ) or lowered.startswith(("find ", "resolve ", "show ")):
        return ChannelDecision(
            channel="task",
            confidence=0.8,
            routing_reason="deterministic_zero_key_task_route",
        )
    return ChannelDecision(
        channel="awareness",
        confidence=0.7,
        routing_reason="no_groq_keys_available_deterministic_awareness",
    )


async def classify_channel(message: str, context_hint: str = "") -> ChannelDecision:
    """
    Classify the user turn into awareness, task, or action. This function
    never raises; failures default to deterministic / awareness routing.
    """
    try:
        with SessionLocal() as db:
            groq_keys = get_key_list(db, "groq_keys")
        if not groq_keys:
            return _deterministic_channel(message)

        client = _create_groq_client(groq_keys[0])
        prompt_parts = [f"USER MESSAGE: {message[:300]}"]
        if context_hint:
            prompt_parts.append(f"RECENT SESSION CONTEXT: {context_hint[:150]}")

        def _call():
            return client.chat.completions.create(
                model="llama-3.1-8b-instant",
                messages=[
                    {"role": "system", "content": CHANNEL_ROUTER_SYSTEM},
                    {"role": "user", "content": "\n".join(prompt_parts)},
                ],
                max_tokens=80,
                temperature=0.1,
            )

        loop = asyncio.get_event_loop()
        response = await loop.run_in_executor(None, _call)
        raw = _strip_markdown_fences(response.choices[0].message.content or "")
        data = json.loads(raw)
        channel = data.get("channel")
        if channel not in {"awareness", "task", "action"}:
            data["channel"] = "awareness"
            data["routing_reason"] = "invalid_channel_corrected_to_awareness"
        return ChannelDecision(**data)
    except Exception as exc:
        return ChannelDecision(
            channel="awareness",
            confidence=0.3,
            routing_reason=f"error_defaulting_to_awareness:{type(exc).__name__}",
        )
