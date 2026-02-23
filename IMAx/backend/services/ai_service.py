"""AI completion service - handles streaming chat with multiple providers."""

import json
import logging
import time
import httpx
import asyncio
from typing import AsyncGenerator, Optional
from config.settings import settings
from services.cost_tracker import count_tokens, count_messages_tokens, calculate_cost

logger = logging.getLogger(__name__)


# Provider base URLs
PROVIDER_URLS = {
    "openai": "https://api.openai.com/v1/chat/completions",
    "anthropic": "https://api.anthropic.com/v1/messages",
    "google": "https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse",
    "groq": "https://api.groq.com/openai/v1/chat/completions",
    "mistral": "https://api.mistral.ai/v1/chat/completions",
    "cohere": "https://api.cohere.com/v2/chat",
    "perplexity": "https://api.perplexity.ai/chat/completions",
    "openrouter": "https://openrouter.ai/api/v1/chat/completions",
    "ollama": "http://localhost:11434/v1/chat/completions",
}


def _get_api_key(provider: str, user_key: Optional[str] = None) -> str:
    """Get API key - user-provided takes priority, then server default."""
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


def _build_openai_format_messages(
    messages: list[dict],
    system_prompt: str,
) -> list[dict]:
    """Build messages in OpenAI format."""
    formatted = [{"role": "system", "content": system_prompt}]

    for msg in messages:
        content = msg.get("content", "")
        files = msg.get("attached_files", [])

        if files and msg.get("role") == "user":
            # Multi-modal message with images
            content_parts = [{"type": "text", "text": content}]
            for f in files:
                if f.get("type", "").startswith("image/"):
                    content_parts.append(
                        {
                            "type": "image_url",
                            "image_url": {
                                "url": f"data:{f['type']};base64,{f['data']}"
                            },
                        }
                    )
            formatted.append({"role": msg["role"], "content": content_parts})
        else:
            formatted.append({"role": msg["role"], "content": content})

    return formatted


def _build_anthropic_messages(
    messages: list[dict],
) -> list[dict]:
    """Build messages in Anthropic format."""
    formatted = []
    for msg in messages:
        if msg.get("role") == "system":
            continue

        content = msg.get("content", "")
        files = msg.get("attached_files", [])

        if files and msg.get("role") == "user":
            content_parts = [{"type": "text", "text": content}]
            for f in files:
                if f.get("type", "").startswith("image/"):
                    content_parts.append(
                        {
                            "type": "image",
                            "source": {
                                "type": "base64",
                                "media_type": f["type"],
                                "data": f["data"],
                            },
                        }
                    )
            formatted.append({"role": msg["role"], "content": content_parts})
        else:
            formatted.append({"role": msg["role"], "content": content})

    return formatted


def _build_google_messages(
    messages: list[dict],
) -> list[dict]:
    """Build messages in Google Gemini format."""
    contents = []
    for msg in messages:
        if msg.get("role") == "system":
            continue
        role = "user" if msg["role"] == "user" else "model"
        parts = [{"text": msg.get("content", "")}]

        files = msg.get("attached_files", [])
        for f in files:
            if f.get("type", "").startswith("image/"):
                parts.append(
                    {
                        "inline_data": {
                            "mime_type": f["type"],
                            "data": f["data"],
                        }
                    }
                )

        contents.append({"role": role, "parts": parts})

    return contents


async def stream_openai_compatible(
    url: str,
    api_key: str,
    model: str,
    messages: list[dict],
    system_prompt: str,
    temperature: float = 0.7,
    max_tokens: Optional[int] = None,
    extra_headers: Optional[dict] = None,
) -> AsyncGenerator[dict, None]:
    """Stream from OpenAI-compatible API (OpenAI, Groq, Mistral, etc.)."""
    formatted_messages = _build_openai_format_messages(messages, system_prompt)
    input_tokens = count_messages_tokens(
        [{"role": m["role"], "content": m["content"] if isinstance(m["content"], str) else str(m["content"])} for m in formatted_messages],
        model,
    )

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
    }
    if extra_headers:
        headers.update(extra_headers)

    body = {
        "model": model,
        "messages": formatted_messages,
        "stream": True,
        "temperature": temperature,
        "stream_options": {"include_usage": True},
    }
    if max_tokens:
        body["max_tokens"] = max_tokens

    start_time = time.time()
    full_content = ""
    output_tokens = 0
    finish_reason = None
    actual_input_tokens = input_tokens
    actual_output_tokens = 0

    async with httpx.AsyncClient(timeout=120.0) as client:
        async with client.stream("POST", url, json=body, headers=headers) as response:
            if response.status_code != 200:
                error_body = await response.aread()
                yield {
                    "type": "error",
                    "error": f"API error {response.status_code}: {error_body.decode()}",
                }
                return

            async for line in response.aiter_lines():
                if not line.startswith("data: "):
                    continue
                data = line[6:].strip()
                if data == "[DONE]":
                    break

                try:
                    chunk = json.loads(data)

                    # Extract usage from stream if available
                    if "usage" in chunk:
                        usage = chunk["usage"]
                        actual_input_tokens = usage.get("prompt_tokens", input_tokens)
                        actual_output_tokens = usage.get("completion_tokens", output_tokens)

                    choices = chunk.get("choices", [])
                    if choices:
                        delta = choices[0].get("delta", {})
                        content = delta.get("content", "")
                        if content:
                            full_content += content
                            output_tokens += 1  # rough estimate
                            yield {"type": "content", "content": content}

                        if choices[0].get("finish_reason"):
                            finish_reason = choices[0]["finish_reason"]
                except json.JSONDecodeError:
                    logger.debug("Malformed SSE chunk in OpenAI stream")
                    continue

    latency_ms = int((time.time() - start_time) * 1000)
    final_output = actual_output_tokens if actual_output_tokens > 0 else count_tokens(full_content, model)

    yield {
        "type": "metadata",
        "metadata": {
            "input_tokens": actual_input_tokens,
            "output_tokens": final_output,
            "total_tokens": actual_input_tokens + final_output,
            "latency_ms": latency_ms,
            "finish_reason": finish_reason,
            "full_content": full_content,
        },
    }


async def stream_anthropic(
    api_key: str,
    model: str,
    messages: list[dict],
    system_prompt: str,
    temperature: float = 0.7,
    max_tokens: Optional[int] = None,
) -> AsyncGenerator[dict, None]:
    """Stream from Anthropic API."""
    anthropic_messages = _build_anthropic_messages(messages)

    headers = {
        "Content-Type": "application/json",
        "x-api-key": api_key,
        "anthropic-version": "2023-06-01",
    }

    body = {
        "model": model,
        "messages": anthropic_messages,
        "system": system_prompt,
        "stream": True,
        "temperature": temperature,
        "max_tokens": max_tokens or 4096,
    }

    start_time = time.time()
    full_content = ""
    input_tokens = 0
    output_tokens = 0
    finish_reason = None

    async with httpx.AsyncClient(timeout=120.0) as client:
        async with client.stream(
            "POST",
            "https://api.anthropic.com/v1/messages",
            json=body,
            headers=headers,
        ) as response:
            if response.status_code != 200:
                error_body = await response.aread()
                yield {
                    "type": "error",
                    "error": f"API error {response.status_code}: {error_body.decode()}",
                }
                return

            async for line in response.aiter_lines():
                if not line.startswith("data: "):
                    continue
                data = line[6:].strip()

                try:
                    chunk = json.loads(data)
                    event_type = chunk.get("type", "")

                    if event_type == "message_start":
                        usage = chunk.get("message", {}).get("usage", {})
                        input_tokens = usage.get("input_tokens", 0)

                    elif event_type == "content_block_delta":
                        delta = chunk.get("delta", {})
                        text = delta.get("text", "")
                        if text:
                            full_content += text
                            yield {"type": "content", "content": text}

                    elif event_type == "message_delta":
                        usage = chunk.get("usage", {})
                        output_tokens = usage.get("output_tokens", 0)
                        finish_reason = chunk.get("delta", {}).get(
                            "stop_reason", "end_turn"
                        )

                    elif event_type == "message_stop":
                        break
                except json.JSONDecodeError:
                    logger.debug("Malformed SSE chunk in Anthropic stream")
                    continue

    latency_ms = int((time.time() - start_time) * 1000)
    if output_tokens == 0:
        output_tokens = count_tokens(full_content, model)

    yield {
        "type": "metadata",
        "metadata": {
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "total_tokens": input_tokens + output_tokens,
            "latency_ms": latency_ms,
            "finish_reason": finish_reason,
            "full_content": full_content,
        },
    }


async def stream_google(
    api_key: str,
    model: str,
    messages: list[dict],
    system_prompt: str,
    temperature: float = 0.7,
    max_tokens: Optional[int] = None,
) -> AsyncGenerator[dict, None]:
    """Stream from Google Gemini API."""
    contents = _build_google_messages(messages)

    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse&key={api_key}"

    body = {
        "contents": contents,
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "generationConfig": {
            "temperature": temperature,
        },
    }
    if max_tokens:
        body["generationConfig"]["maxOutputTokens"] = max_tokens

    start_time = time.time()
    full_content = ""
    input_tokens = 0
    output_tokens = 0

    async with httpx.AsyncClient(timeout=120.0) as client:
        async with client.stream("POST", url, json=body) as response:
            if response.status_code != 200:
                error_body = await response.aread()
                yield {
                    "type": "error",
                    "error": f"API error {response.status_code}: {error_body.decode()}",
                }
                return

            async for line in response.aiter_lines():
                if not line.startswith("data: "):
                    continue
                data = line[6:].strip()

                try:
                    chunk = json.loads(data)
                    candidates = chunk.get("candidates", [])
                    if candidates:
                        parts = candidates[0].get("content", {}).get("parts", [])
                        for part in parts:
                            text = part.get("text", "")
                            if text:
                                full_content += text
                                yield {"type": "content", "content": text}

                    usage = chunk.get("usageMetadata", {})
                    if usage:
                        input_tokens = usage.get("promptTokenCount", 0)
                        output_tokens = usage.get("candidatesTokenCount", 0)
                except json.JSONDecodeError:
                    logger.debug("Malformed SSE chunk in Google stream")
                    continue

    latency_ms = int((time.time() - start_time) * 1000)

    yield {
        "type": "metadata",
        "metadata": {
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "total_tokens": input_tokens + output_tokens,
            "latency_ms": latency_ms,
            "finish_reason": "stop",
            "full_content": full_content,
        },
    }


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
    Universal streaming completion. Routes to the appropriate provider.

    Yields dicts with keys:
      - {"type": "content", "content": "..."}
      - {"type": "metadata", "metadata": {...}}
      - {"type": "error", "error": "..."}
    """
    resolved_key = _get_api_key(provider, api_key)
    if not resolved_key and provider != "ollama":
        yield {"type": "error", "error": f"No API key configured for {provider}"}
        return

    enhanced_prompt = _build_system_prompt(system_prompt, response_length, language)

    if provider == "anthropic":
        async for chunk in stream_anthropic(
            resolved_key, model, messages, enhanced_prompt, temperature, max_tokens
        ):
            yield chunk

    elif provider == "google":
        async for chunk in stream_google(
            resolved_key, model, messages, enhanced_prompt, temperature, max_tokens
        ):
            yield chunk

    elif provider in ("openai", "groq", "mistral", "perplexity", "openrouter", "ollama", "cohere"):
        url = base_url or PROVIDER_URLS.get(provider, "")

        extra_headers = {}
        if provider == "openrouter":
            extra_headers["HTTP-Referer"] = "https://imax.app"
            extra_headers["X-Title"] = "IMAx"
        elif provider == "cohere":
            extra_headers["X-Client-Name"] = "imax"

        async for chunk in stream_openai_compatible(
            url, resolved_key, model, messages, enhanced_prompt,
            temperature, max_tokens, extra_headers
        ):
            yield chunk

    else:
        yield {"type": "error", "error": f"Unknown provider: {provider}"}
