"""AI completion service — LangChain-based multi-provider streaming."""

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

    parts.append(
        "Format your response using markdown when appropriate. "
        "Use code blocks with language identifiers for code snippets."
    )

    return "\n\n".join(parts) if parts else "You are a helpful AI assistant."


# ── LangChain model factory ─────────────────────────────────────────────

def _create_chat_model(
    provider: str,
    model: str,
    api_key: str,
    temperature: float,
    max_tokens: Optional[int],
    base_url: Optional[str],
):
    """Create the appropriate LangChain ChatModel for the given provider."""

    if provider == "openai":
        from langchain_openai import ChatOpenAI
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


# ── Message conversion ──────────────────────────────────────────────────

def _build_langchain_messages(
    messages: list[dict],
    system_prompt: str,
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
                # Multi-modal: text + images
                content_parts: list = [{"type": "text", "text": content}]
                for f in files:
                    if f.get("type", "").startswith("image/"):
                        content_parts.append({
                            "type": "image_url",
                            "image_url": {
                                "url": f"data:{f['type']};base64,{f['data']}"
                            },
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
        )
    except Exception as e:
        yield {"type": "error", "error": f"Failed to initialize {provider}: {e}"}
        return

    # Convert messages to LangChain format
    lc_messages = _build_langchain_messages(messages, enhanced_prompt)

    # Estimate input tokens (tiktoken-based, pre-call)
    input_text = " ".join(
        m.content if isinstance(m.content, str) else str(m.content)
        for m in lc_messages
    )
    input_tokens_est = count_tokens(input_text, model)

    start_time = time.time()
    full_content = ""
    actual_input_tokens = input_tokens_est
    actual_output_tokens = 0
    finish_reason = None

    try:
        async for chunk in chat_model.astream(lc_messages):
            # Extract text content from chunk
            content = chunk.content if isinstance(chunk.content, str) else ""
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

    # Fallback token count if usage metadata wasn't available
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
