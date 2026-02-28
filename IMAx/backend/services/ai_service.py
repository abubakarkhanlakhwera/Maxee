"""AI completion service — LangChain-based multi-provider streaming."""

import base64
import csv
import io
import json
import logging
import time
from typing import AsyncGenerator, Optional

from langchain_core.messages import HumanMessage, SystemMessage, AIMessage

from config.settings import settings
from services.cost_tracker import count_tokens

logger = logging.getLogger(__name__)

# ── Frontend → backend provider key aliases ──────────────────────────────
PROVIDER_ALIASES: dict[str, str] = {
    "claude": "anthropic",
    "grok": "xai",
    "gemini": "google",
}

# OpenAI-compatible provider base URLs
OAI_COMPATIBLE_URLS: dict[str, str] = {
    "perplexity": "https://api.perplexity.ai/v1",
    "openrouter": "https://openrouter.ai/api/v1",
    "ollama": "http://localhost:11434/v1",
    "cohere": "https://api.cohere.com/compatibility/v1",
    "xai": "https://api.x.ai/v1",
}


def normalize_provider(provider: str) -> str:
    """Map frontend provider IDs (claude, grok, gemini) to canonical backend keys."""
    return PROVIDER_ALIASES.get(provider, provider)


def _get_api_key(provider: str, user_key: Optional[str] = None) -> str:
    """Get API key — user-provided takes priority, then server default."""
    if user_key:
        return user_key

    key_map = {
        "openai": settings.openai_api_key,
        "anthropic": settings.anthropic_api_key,
        "google": settings.google_api_key,
        "groq": settings.groq_api_key,
        "mistral": settings.mistral_api_key,
        "cohere": settings.cohere_api_key,
        "perplexity": settings.perplexity_api_key,
        "openrouter": settings.openrouter_api_key,
    }
    return key_map.get(provider, "")


def _build_system_prompt(
    base_prompt: Optional[str],
    response_length: Optional[str],
    language: Optional[str],
) -> str:
    """Build enhanced system prompt with response settings."""
    parts = []

    if base_prompt:
        parts.append(base_prompt)

    if response_length and response_length != "auto":
        length_instructions = {
            "short": "Keep your responses concise and to the point. Use bullet points where appropriate. Aim for 2-4 sentences.",
            "medium": "Provide moderate detail in your responses. Use paragraphs and bullet points as needed. Aim for comprehensive but not verbose answers.",
            "long": "Provide a comprehensive and detailed response. Be thorough, cover edge cases, and include examples where helpful.",
        }
        if response_length in length_instructions:
            parts.append(length_instructions[response_length])

    if language and language != "English":
        parts.append(f"Respond in {language}.")

    # Skip markdown formatting for interview prompts (they need plain text + speed)
    is_interview = base_prompt and any(
        kw in base_prompt.lower()
        for kw in ("interview", "live interview", "answer engine")
    )
    if not is_interview:
        parts.append(
            "Format your response using markdown when appropriate. "
            "Use code blocks with language identifiers for code snippets."
        )

    return "\n\n".join(parts) if parts else "You are a helpful AI assistant."


# ── Reasoning model detection ────────────────────────────────────────────
_REASONING_MODEL_PREFIXES = ("o1", "o3", "o4", "gpt-5")

def _is_reasoning_model(model: str) -> bool:
    """Detect OpenAI reasoning models that use max_completion_tokens."""
    m = model.lower()
    return any(m.startswith(p) for p in _REASONING_MODEL_PREFIXES)


# ── LangChain model factory ─────────────────────────────────────────────

def _create_chat_model(
    provider: str,
    model: str,
    api_key: str,
    temperature: float,
    max_tokens: Optional[int],
    base_url: Optional[str],
    reasoning_effort: Optional[str] = None,
):
    """Create the appropriate LangChain ChatModel for the given provider."""

    if provider == "openai":
        from langchain_openai import ChatOpenAI
        # Reasoning models (o1, o3, gpt-5*) use max_completion_tokens, not max_tokens.
        # max_completion_tokens caps the TOTAL output (reasoning + visible content).
        # reasoning_effort: "none" disables reasoning for speed, "low"/"medium"/"high".
        if _is_reasoning_model(model):
            return ChatOpenAI(
                model=model, api_key=api_key,
                temperature=temperature,
                max_completion_tokens=max_tokens,
                reasoning_effort=reasoning_effort or None,
                streaming=True, stream_usage=True,
            )
        return ChatOpenAI(
            model=model, api_key=api_key,
            temperature=temperature, max_tokens=max_tokens,
            streaming=True, stream_usage=True,
        )

    if provider == "anthropic":
        from langchain_anthropic import ChatAnthropic
        return ChatAnthropic(
            model=model, api_key=api_key,
            temperature=temperature, max_tokens=max_tokens or 4096,
            streaming=True,
        )

    if provider == "google":
        from langchain_google_genai import ChatGoogleGenerativeAI
        return ChatGoogleGenerativeAI(
            model=model, google_api_key=api_key,
            temperature=temperature, max_output_tokens=max_tokens,
            streaming=True,
        )

    if provider == "groq":
        from langchain_groq import ChatGroq
        return ChatGroq(
            model=model, api_key=api_key,
            temperature=temperature, max_tokens=max_tokens,
            streaming=True,
        )

    if provider == "mistral":
        from langchain_mistralai import ChatMistralAI
        return ChatMistralAI(
            model=model, api_key=api_key,
            temperature=temperature, max_tokens=max_tokens,
            streaming=True,
        )

    # All other OpenAI-compatible providers: xai, perplexity, openrouter, ollama, cohere
    from langchain_openai import ChatOpenAI
    url = base_url or OAI_COMPATIBLE_URLS.get(provider, "")
    if not url:
        raise ValueError(f"Unknown provider: {provider}")

    return ChatOpenAI(
        model=model, api_key=api_key, base_url=url,
        temperature=temperature, max_tokens=max_tokens,
        streaming=True, stream_usage=True,
    )


# ── Document text extraction ────────────────────────────────────────────

# Max characters to extract from a single document (prevent token explosion)
_MAX_EXTRACT_CHARS = 100_000


def _extract_file_text(name: str, mime: str, b64_data: str) -> str:
    """
    Best-effort text extraction from base64-encoded files.
    Returns extracted text (truncated to _MAX_EXTRACT_CHARS) or a placeholder.
    """
    try:
        raw = base64.b64decode(b64_data)
    except Exception:
        return f"[Could not decode file: {name}]"

    # ── Plain-text family ────────────────────────────────────────
    text_mimes = (
        "text/", "application/json", "application/xml",
        "application/javascript", "application/x-yaml",
    )
    if any(mime.startswith(t) for t in text_mimes):
        try:
            text = raw.decode("utf-8", errors="replace")
            # Pretty-print JSON for readability
            if mime == "application/json":
                try:
                    text = json.dumps(json.loads(text), indent=2, ensure_ascii=False)
                except (json.JSONDecodeError, TypeError):
                    pass
            return text[:_MAX_EXTRACT_CHARS]
        except Exception:
            return f"[Could not read text file: {name}]"

    # ── CSV ──────────────────────────────────────────────────────
    if mime == "text/csv":
        try:
            text = raw.decode("utf-8", errors="replace")
            reader = csv.reader(io.StringIO(text))
            rows = [", ".join(row) for row in reader]
            return "\n".join(rows)[:_MAX_EXTRACT_CHARS]
        except Exception:
            return f"[Could not parse CSV: {name}]"

    # ── PDF  (PyMuPDF / fitz — fast C-based) ─────────────────────
    if mime == "application/pdf":
        try:
            import fitz  # PyMuPDF
            doc = fitz.open(stream=raw, filetype="pdf")
            pages = []
            for page in doc:
                pages.append(page.get_text())
            text = "\n\n".join(pages)
            return text[:_MAX_EXTRACT_CHARS] if text.strip() else f"[PDF has no extractable text: {name}]"
        except ImportError:
            return f"[PDF support requires PyMuPDF — install with: pip install pymupdf. File: {name}]"
        except Exception as e:
            return f"[Could not extract PDF text: {name} — {e}]"

    # ── Word (.docx) ─────────────────────────────────────────────
    docx_mimes = (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/msword",
    )
    if mime in docx_mimes:
        try:
            import docx  # python-docx
            doc = docx.Document(io.BytesIO(raw))
            text = "\n\n".join(p.text for p in doc.paragraphs if p.text.strip())
            return text[:_MAX_EXTRACT_CHARS] if text.strip() else f"[Word document has no text: {name}]"
        except ImportError:
            return f"[Word support requires python-docx — install with: pip install python-docx. File: {name}]"
        except Exception as e:
            return f"[Could not extract Word text: {name} — {e}]"

    # ── PowerPoint (.pptx) ───────────────────────────────────────
    pptx_mimes = (
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "application/vnd.ms-powerpoint",
    )
    if mime in pptx_mimes:
        try:
            from pptx import Presentation
            prs = Presentation(io.BytesIO(raw))
            slides = []
            for i, slide in enumerate(prs.slides, 1):
                texts = []
                for shape in slide.shapes:
                    if shape.has_text_frame:
                        for paragraph in shape.text_frame.paragraphs:
                            t = paragraph.text.strip()
                            if t:
                                texts.append(t)
                if texts:
                    slides.append(f"[Slide {i}]\n" + "\n".join(texts))
            text = "\n\n".join(slides)
            return text[:_MAX_EXTRACT_CHARS] if text.strip() else f"[PowerPoint has no text: {name}]"
        except ImportError:
            return f"[PowerPoint support requires python-pptx — install with: pip install python-pptx. File: {name}]"
        except Exception as e:
            return f"[Could not extract PowerPoint text: {name} — {e}]"

    # ── Excel (.xlsx) ────────────────────────────────────────────
    xlsx_mimes = (
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-excel",
    )
    if mime in xlsx_mimes:
        try:
            import openpyxl
            wb = openpyxl.load_workbook(io.BytesIO(raw), read_only=True, data_only=True)
            sheets = []
            for ws in wb.worksheets:
                rows = []
                for row in ws.iter_rows(values_only=True):
                    cells = [str(c) if c is not None else "" for c in row]
                    rows.append(", ".join(cells))
                if rows:
                    sheets.append(f"[Sheet: {ws.title}]\n" + "\n".join(rows))
            text = "\n\n".join(sheets)
            return text[:_MAX_EXTRACT_CHARS] if text.strip() else f"[Excel has no data: {name}]"
        except ImportError:
            return f"[Excel support requires openpyxl — install with: pip install openpyxl. File: {name}]"
        except Exception as e:
            return f"[Could not extract Excel data: {name} — {e}]"

    # ── RTF ──────────────────────────────────────────────────────
    if mime == "application/rtf":
        try:
            from striprtf.striprtf import rtf_to_text
            text = rtf_to_text(raw.decode("utf-8", errors="replace"))
            return text[:_MAX_EXTRACT_CHARS]
        except ImportError:
            return f"[RTF support requires striprtf — install with: pip install striprtf. File: {name}]"
        except Exception as e:
            return f"[Could not extract RTF text: {name} — {e}]"

    # ── Fallback ─────────────────────────────────────────────────
    return f"[Unsupported file type ({mime}): {name}]"


# ── Message conversion ──────────────────────────────────────────────────

def _build_langchain_messages(
    messages: list[dict],
    system_prompt: str,
    image_detail: str = "auto",
) -> list:
    """Convert raw message dicts to LangChain message objects."""
    lc_messages = [SystemMessage(content=system_prompt)]

    for msg in messages:
        content = msg.get("content", "")
        files = msg.get("attached_files", [])
        role = msg.get("role", "user")

        if role == "system":
            continue  # already handled above

        if role == "user":
            if files:
                # Multi-modal: text + images, or text + document extracts
                content_parts: list = [{"type": "text", "text": content}]
                for f in files:
                    ftype = f.get("type", "")
                    fdata = f.get("data") or f.get("base64", "")
                    fname = f.get("name", "file")

                    if ftype.startswith("image/"):
                        data_url = f"data:{ftype};base64,{fdata}"
                        content_parts.append({
                            "type": "image_url",
                            "image_url": {
                                "url": data_url,
                                "detail": image_detail,
                            },
                        })
                    else:
                        # Non-image file: decode and extract text content
                        text_content = _extract_file_text(fname, ftype, fdata)
                        if text_content:
                            content_parts.append({
                                "type": "text",
                                "text": f"\n\n--- Attached file: {fname} ---\n{text_content}\n--- End of {fname} ---",
                            })
                lc_messages.append(HumanMessage(content=content_parts))
            else:
                lc_messages.append(HumanMessage(content=content))

        elif role == "assistant":
            lc_messages.append(AIMessage(content=content))

    return lc_messages


# ── Streaming completion ─────────────────────────────────────────────────

async def stream_completion(
    provider: str,
    model: str,
    messages: list[dict],
    system_prompt: str,
    api_key: Optional[str] = None,
    base_url: Optional[str] = None,
    temperature: float = 0.7,
    max_tokens: Optional[int] = None,
    response_length: Optional[str] = None,
    language: Optional[str] = None,
    rapid: bool = False,
    reasoning_effort: Optional[str] = None,
) -> AsyncGenerator[dict, None]:
    """
    Universal streaming completion via LangChain.

    Yields dicts with keys:
      - {"type": "content", "content": "..."}
      - {"type": "metadata", "metadata": {...}}
      - {"type": "error", "error": "..."}
    """
    canonical = normalize_provider(provider)
    resolved_key = _get_api_key(canonical, api_key)

    if not resolved_key and canonical != "ollama":
        yield {"type": "error", "error": f"No API key configured for {provider}"}
        return

    enhanced_prompt = _build_system_prompt(system_prompt, response_length, language)

    # Create LangChain chat model
    try:
        chat_model = _create_chat_model(
            canonical, model, resolved_key, temperature, max_tokens, base_url,
            reasoning_effort=reasoning_effort,
        )
    except Exception as e:
        yield {"type": "error", "error": f"Failed to initialize {provider}: {e}"}
        return

    # ── Server-side context guard ──────────────────────────────────────
    # Strip base64 attachment data from all but the last 4 user messages to
    # keep the payload lean.  The frontend already does this, but a belt-and-
    # suspenders approach avoids accidental context explosions from other
    # callers (tests, curl, …).
    _KEEP_ATTACHMENTS_LAST = 2
    user_msg_idx = 0
    user_msg_total = sum(1 for m in messages if m.get("role") == "user")
    trimmed_messages = []
    for m in messages:
        if m.get("role") == "user":
            user_msg_idx += 1
            if user_msg_idx <= user_msg_total - _KEEP_ATTACHMENTS_LAST:
                # Strip heavy file data from older user messages
                trimmed = {**m, "attached_files": []}
                trimmed_messages.append(trimmed)
                continue
        trimmed_messages.append(m)

    # Convert messages to LangChain format
    image_detail = "low" if rapid else "auto"
    lc_messages = _build_langchain_messages(trimmed_messages, enhanced_prompt, image_detail)
    start_time = time.time()
    full_content = ""
    actual_input_tokens = 0
    actual_output_tokens = 0
    reasoning_tokens = 0
    finish_reason = None
    chunk_count = 0

    try:
        async for chunk in chat_model.astream(lc_messages):
            chunk_count += 1
            # Extract text content from chunk
            raw_content = chunk.content
            content = raw_content if isinstance(raw_content, str) else ""
            
            if content:
                full_content += content
                yield {"type": "content", "content": content}

            # Extract token usage from chunk metadata (provider-dependent)
            usage = getattr(chunk, "usage_metadata", None)
            if usage:
                actual_input_tokens = usage.get(
                    "input_tokens",
                    usage.get("prompt_tokens", actual_input_tokens),
                )
                actual_output_tokens = usage.get(
                    "output_tokens",
                    usage.get("completion_tokens", actual_output_tokens),
                )
                # Track reasoning tokens for reasoning models (o1, o3, gpt-5-nano, etc.)
                output_details = usage.get("output_token_details") or {}
                reasoning_tokens = output_details.get("reasoning", 0)

            # Extract finish reason
            meta = getattr(chunk, "response_metadata", None) or {}
            fr = meta.get("finish_reason") or meta.get("stop_reason")
            if fr:
                finish_reason = fr

    except Exception as e:
        logger.error(f"Stream error for {provider}/{model}: {e}", exc_info=True)
        yield {"type": "error", "error": f"{provider} stream error: {e}"}
        return

    latency_ms = int((time.time() - start_time) * 1000)

    # ── Reasoning model guard ────────────────────────────────────────
    # Reasoning models (o1, o3, gpt-5-nano) consume "reasoning tokens" before
    # producing visible output. If the model exhausted its budget on reasoning
    # (finish_reason=length, full_content empty), retry without token cap.
    if not full_content and finish_reason == "length" and reasoning_tokens > 0:
        logger.warning(
            f"[stream] Reasoning model exhausted token budget on reasoning "
            f"(reasoning_tokens={reasoning_tokens}, max_tokens={max_tokens}). "
            f"Retrying without token cap."
        )
        # Retry without max_tokens limit
        try:
            retry_model = _create_chat_model(
                canonical, model, resolved_key, temperature, None, base_url,
            )
            start_time = time.time()
            async for chunk in retry_model.astream(lc_messages):
                raw_content = chunk.content
                content = raw_content if isinstance(raw_content, str) else ""
                if content:
                    full_content += content
                    yield {"type": "content", "content": content}
                usage = getattr(chunk, "usage_metadata", None)
                if usage:
                    actual_input_tokens = usage.get("input_tokens", actual_input_tokens)
                    actual_output_tokens = usage.get("output_tokens", actual_output_tokens)
                meta = getattr(chunk, "response_metadata", None) or {}
                fr = meta.get("finish_reason") or meta.get("stop_reason")
                if fr:
                    finish_reason = fr
            latency_ms += int((time.time() - start_time) * 1000)
        except Exception as e:
            logger.error(f"Retry stream error: {e}", exc_info=True)
            if not full_content:
                yield {"type": "error", "error": f"{provider} retry error: {e}"}
                return

    # Fallback token counts if usage metadata wasn't provided by the API
    if actual_input_tokens == 0:
        # Estimate input tokens lazily (AFTER streaming, not before)
        input_text = " ".join(
            m.content if isinstance(m.content, str) else str(m.content)
            for m in lc_messages
        )
        actual_input_tokens = count_tokens(input_text, model)

    if actual_output_tokens == 0:
        actual_output_tokens = count_tokens(full_content, model)

    yield {
        "type": "metadata",
        "metadata": {
            "input_tokens": actual_input_tokens,
            "output_tokens": actual_output_tokens,
            "total_tokens": actual_input_tokens + actual_output_tokens,
            "latency_ms": latency_ms,
            "finish_reason": finish_reason or "stop",
            "full_content": full_content,
        },
    }
