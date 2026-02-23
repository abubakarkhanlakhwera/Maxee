"""Token counting and cost tracking utilities."""

import logging
import tiktoken
from config.pricing import get_cost, PROVIDER_PRICING

logger = logging.getLogger(__name__)


def count_tokens(text: str, model: str = "gpt-4o") -> int:
    """Count tokens in text using tiktoken."""
    try:
        encoding = tiktoken.encoding_for_model(model)
    except KeyError:
        encoding = tiktoken.get_encoding("cl100k_base")
    return len(encoding.encode(text))


def count_messages_tokens(
    messages: list[dict], model: str = "gpt-4o"
) -> int:
    """Count tokens in a list of chat messages."""
    try:
        encoding = tiktoken.encoding_for_model(model)
    except KeyError:
        encoding = tiktoken.get_encoding("cl100k_base")

    tokens = 0
    for msg in messages:
        tokens += 3  # message overhead
        for key, value in msg.items():
            if isinstance(value, str):
                tokens += len(encoding.encode(value))
        tokens += 1  # role overhead
    tokens += 3  # reply priming
    return tokens


def calculate_cost(
    provider: str,
    model: str,
    input_tokens: int,
    output_tokens: int,
) -> float:
    """Calculate cost in USD."""
    return get_cost(provider, model, input_tokens, output_tokens)


def get_available_models(provider: str) -> list[str]:
    """Get available models for a provider."""
    return list(PROVIDER_PRICING.get(provider, {}).keys())


def get_supported_providers() -> list[dict]:
    """Get list of all supported providers with their models."""
    providers = []
    for key, models in PROVIDER_PRICING.items():
        model_list = [
            {"name": m, "input_price": p["input"], "output_price": p["output"]}
            for m, p in models.items()
            if m != "default"
        ]
        providers.append(
            {
                "key": key,
                "name": key.replace("_", " ").title(),
                "models": model_list,
            }
        )
    return providers
