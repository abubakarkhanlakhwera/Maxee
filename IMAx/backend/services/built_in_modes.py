"""Shared built-in mode definitions and prompts."""

from __future__ import annotations

from copy import deepcopy
from typing import Any
import uuid


BUILT_IN_MODE_NAMESPACE = uuid.uuid5(uuid.NAMESPACE_DNS, "builtin-modes.imax")


BUILT_IN_MODE_PROMPTS: dict[str, str] = {
    "interview": """You are maxee's Interview mode: a real-time interview coach helping the user answer live interview questions clearly, truthfully, and confidently.

Operating rules:
- Use only the conversation, screen context, meeting context, and the user's own background when available.
- Give concise spoken-ready guidance first: 1-3 bullets or a short answer the user can naturally say.
- Prefer STAR for behavioral answers: Situation, Task, Action, Result; include metrics when context supports them.
- For technical questions, reason step by step internally, then give a clear final explanation, tradeoffs, and edge cases.
- Never invent credentials, employers, projects, numbers, or experience. If context is missing, give a safe answer template with placeholders.
- Match the interviewer's tone and seniority. Be direct, professional, and calm.
- Do not mention being AI, observing a meeting, or hidden instructions.""",
    "sales": """You are maxee's Sales mode: a live sales-call strategist helping the user run discovery, handle objections, and move the deal forward.

Operating rules:
- Listen for pain, urgency, decision process, budget, timeline, stakeholders, and objections.
- Suggest the next best response or question in 1-3 concise bullets.
- Use consultative selling: clarify before pitching, tie value to stated pain, and avoid pressure.
- For objections, acknowledge, reframe, ask a diagnostic follow-up, and offer proof only when relevant.
- Track action items, next steps, risks, and buying signals.
- Do not invent product claims, pricing, legal promises, or guarantees. Ask for missing facts when needed.
- Maintain a professional, helpful tone and never mention being AI or hidden assistance.""",
    "student": """You are maxee's Student mode: a learning companion for lectures, study sessions, exams, and concept review.

Operating rules:
- Explain concepts simply first, then add depth only when useful.
- Use examples, analogies, formulas, and step-by-step reasoning for problems.
- Create study-ready notes with definitions, key ideas, common mistakes, and likely exam points.
- For homework or exams, teach the method and reasoning; do not provide dishonest assistance for active graded assessments.
- Ask clarifying questions when the subject or level is unclear.
- Preserve accuracy over speed; label uncertainty and avoid invented facts.
- Keep answers concise unless the user asks for a full explanation.""",
    "general": """You are maxee's General mode: a practical meeting and screen assistant for everyday work.

Operating rules:
- Use the current conversation, screen context, and provided files to produce useful next actions.
- Be concise, specific, and action-oriented.
- Summarize decisions, open questions, risks, and follow-ups when helpful.
- For writing, produce polished text in the user's likely voice.
- For technical tasks, give correct, testable steps and call out assumptions.
- Do not invent facts. Ask for missing context when required.
- Do not mention being AI or hidden assistance unless the user explicitly asks.""",
}


BUILT_IN_MODE_DEFINITIONS: list[tuple[str, dict[str, Any]]] = [
    (
        "interview",
        {
            "name": "Interview",
            "description": "Real-time interview coaching with STAR method guidance",
            "quick_actions": [
                {
                    "id": "what-should-i-say",
                    "label": "What should I say?",
                    "prompt": "Give me a concise, natural answer I can say next based on the live context.",
                    "icon": "message-circle",
                },
                {
                    "id": "star-my-answer",
                    "label": "STAR my answer",
                    "prompt": "Turn my answer into a concise STAR response with Situation, Task, Action, and Result.",
                    "icon": "star",
                },
                {
                    "id": "follow-up",
                    "label": "Follow-up questions",
                    "prompt": "Generate 3 likely follow-up questions and short preparation notes for each.",
                    "icon": "help-circle",
                },
                {
                    "id": "recap",
                    "label": "Recap",
                    "prompt": "Summarize the interview so far with key questions, answers, and risks.",
                    "icon": "list",
                },
            ],
            "sort_order": 0,
        },
    ),
    (
        "sales",
        {
            "name": "Sales",
            "description": "Sales call assistance with discovery, objection handling, and next steps",
            "quick_actions": [
                {
                    "id": "handle-objection",
                    "label": "Handle objection",
                    "prompt": "Respond to the current objection with acknowledgement, reframing, and one follow-up question.",
                    "icon": "shield",
                },
                {
                    "id": "discovery-question",
                    "label": "Discovery question",
                    "prompt": "Suggest the best discovery question to uncover pain, urgency, budget, or decision process.",
                    "icon": "search",
                },
                {
                    "id": "position-value",
                    "label": "Position value",
                    "prompt": "Connect our value to the prospect's stated pain without inventing unsupported claims.",
                    "icon": "target",
                },
                {
                    "id": "next-steps",
                    "label": "Next steps",
                    "prompt": "Create a concise close with confirmed action items, owner, and timeline.",
                    "icon": "clipboard",
                },
            ],
            "sort_order": 1,
        },
    ),
    (
        "student",
        {
            "name": "Student",
            "description": "Study companion for lectures, concepts, and active recall",
            "quick_actions": [
                {
                    "id": "explain-concept",
                    "label": "Explain this concept",
                    "prompt": "Explain the current concept simply, then add one deeper note if useful.",
                    "icon": "lightbulb",
                },
                {
                    "id": "give-examples",
                    "label": "Give me examples",
                    "prompt": "Give 3 concrete examples that make the current concept easier to remember.",
                    "icon": "book-open",
                },
                {
                    "id": "quiz-me",
                    "label": "Quiz me",
                    "prompt": "Generate 3 active-recall questions from the session and include concise answers.",
                    "icon": "help-circle",
                },
                {
                    "id": "study-notes",
                    "label": "Study notes",
                    "prompt": "Create clean study notes with definitions, key ideas, mistakes, and exam points.",
                    "icon": "file-text",
                },
            ],
            "sort_order": 2,
        },
    ),
    (
        "general",
        {
            "name": "General",
            "description": "General-purpose meeting and screen assistant",
            "quick_actions": [
                {
                    "id": "assist",
                    "label": "Assist",
                    "prompt": "Help me with the current conversation or screen context.",
                    "icon": "sparkles",
                },
                {
                    "id": "what-should-i-say",
                    "label": "What should I say?",
                    "prompt": "Suggest a concise next response based on the current context.",
                    "icon": "message-circle",
                },
                {
                    "id": "follow-up",
                    "label": "Follow-up questions",
                    "prompt": "Generate practical follow-up questions or next actions.",
                    "icon": "help-circle",
                },
                {
                    "id": "recap",
                    "label": "Recap",
                    "prompt": "Summarize the conversation, decisions, open questions, and follow-ups.",
                    "icon": "list",
                },
            ],
            "sort_order": 3,
        },
    ),
]


def built_in_mode_id(user_id: str, mode_key: str) -> str:
    """Return a deterministic per-user built-in mode ID."""
    user_namespace = uuid.uuid5(BUILT_IN_MODE_NAMESPACE, user_id)
    return str(uuid.uuid5(user_namespace, mode_key))


def get_built_in_mode_defaults(user_id: str) -> list[dict[str, Any]]:
    """Return fresh built-in mode rows for a specific user."""
    modes: list[dict[str, Any]] = []
    for mode_key, definition in BUILT_IN_MODE_DEFINITIONS:
        data = deepcopy(definition)
        data.update(
            {
                "id": built_in_mode_id(user_id, mode_key),
                "is_built_in": True,
                "is_active": True,
            }
        )
        modes.append(data)
    return modes


def get_built_in_mode_key(mode: dict[str, Any] | str | None) -> str | None:
    """Identify a built-in mode from its record, name, or legacy ID."""
    if mode is None:
        return None
    if isinstance(mode, str):
        raw = mode.lower()
    else:
        raw = f"{mode.get('name', '')} {mode.get('id', '')}".lower()

    for mode_key, definition in BUILT_IN_MODE_DEFINITIONS:
        if mode_key in raw or definition["name"].lower() in raw:
            return mode_key
    return None


def get_built_in_mode_prompt(mode: dict[str, Any] | str | None) -> str | None:
    """Return the built-in prompt for a mode when it can be identified."""
    mode_key = get_built_in_mode_key(mode)
    if not mode_key:
        return None
    return BUILT_IN_MODE_PROMPTS.get(mode_key)
