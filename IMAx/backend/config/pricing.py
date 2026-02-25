"""
AI Provider pricing data - cost per 1M tokens (input/output).
Sourced from cloudprice.net. All prices in USD.
"""

PROVIDER_PRICING: dict[str, dict[str, dict[str, float]]] = {
    "openai": {
        "gpt-5.2": {"input": 1.75, "output": 14.00},
        "gpt-5.1": {"input": 1.25, "output": 10.00},
        "gpt-5": {"input": 1.25, "output": 10.00},
        "gpt-5-mini": {"input": 0.25, "output": 2.00},
        "gpt-5-nano": {"input": 0.05, "output": 0.40},
        "o3": {"input": 2.00, "output": 8.00},
        "o3-mini": {"input": 1.10, "output": 4.40},
        "o4-mini": {"input": 1.10, "output": 4.40},
        "o1": {"input": 15.00, "output": 60.00},
        "o1-mini": {"input": 1.10, "output": 4.40},
        "gpt-4.1": {"input": 2.00, "output": 8.00},
        "gpt-4.1-mini": {"input": 0.40, "output": 1.60},
        "gpt-4.1-nano": {"input": 0.10, "output": 0.40},
        "gpt-4o": {"input": 2.50, "output": 10.00},
        "gpt-4o-mini": {"input": 0.15, "output": 0.60},
        "gpt-4-turbo": {"input": 10.00, "output": 30.00},
        "gpt-4": {"input": 30.00, "output": 60.00},
        "gpt-3.5-turbo": {"input": 0.50, "output": 1.50},
    },
    "anthropic": {
        "claude-opus-4.6-20250715": {"input": 5.00, "output": 25.00},
        "claude-sonnet-4.6-20250715": {"input": 3.00, "output": 15.00},
        "claude-opus-4.5-20250415": {"input": 5.00, "output": 25.00},
        "claude-sonnet-4.5-20250415": {"input": 3.00, "output": 15.00},
        "claude-haiku-4.5-20250415": {"input": 1.00, "output": 5.00},
        "claude-opus-4.1-20250618": {"input": 15.00, "output": 75.00},
        "claude-sonnet-4-20250514": {"input": 3.00, "output": 15.00},
        "claude-opus-4-20250514": {"input": 15.00, "output": 75.00},
        "claude-3.7-sonnet-20250219": {"input": 3.00, "output": 15.00},
        "claude-3-5-sonnet-20241022": {"input": 3.00, "output": 15.00},
        "claude-3-5-haiku-20241022": {"input": 1.00, "output": 5.00},
        "claude-3-opus-20240229": {"input": 15.00, "output": 75.00},
        "claude-3-haiku-20240307": {"input": 0.25, "output": 1.25},
    },
    "google": {
        "gemini-3.1-pro": {"input": 2.00, "output": 12.00},
        "gemini-3-pro": {"input": 2.00, "output": 12.00},
        "gemini-3-flash": {"input": 0.50, "output": 3.00},
        "gemini-2.5-pro": {"input": 1.25, "output": 10.00},
        "gemini-2.5-flash": {"input": 0.30, "output": 2.50},
        "gemini-2.0-flash": {"input": 0.15, "output": 0.60},
        "gemini-2.0-flash-lite": {"input": 0.075, "output": 0.30},
        "gemini-1.5-pro": {"input": 1.25, "output": 5.00},
        "gemini-1.5-flash": {"input": 0.075, "output": 0.30},
    },
    "groq": {
        "llama-3.3-70b-versatile": {"input": 0.59, "output": 0.79},
        "llama-3.1-8b-instant": {"input": 0.05, "output": 0.08},
        "llama-guard-4-12b": {"input": 0.20, "output": 0.20},
        "gemma2-9b-it": {"input": 0.05, "output": 0.08},
        "qwen-qwq-32b": {"input": 0.29, "output": 0.59},
        "gpt-oss-120b": {"input": 0.15, "output": 0.60},
        "gpt-oss-20b": {"input": 0.07, "output": 0.30},
        "llama4-scout-17b-16e-instruct": {"input": 0.11, "output": 0.34},
        "llama4-maverick-17b-128e-instruct": {"input": 0.20, "output": 0.60},
    },
    "mistral": {
        "mistral-large-latest": {"input": 0.50, "output": 1.50},
        "magistral-medium-latest": {"input": 2.00, "output": 5.00},
        "magistral-small-latest": {"input": 0.50, "output": 1.50},
        "mistral-medium-latest": {"input": 0.40, "output": 2.00},
        "mistral-small-latest": {"input": 0.10, "output": 0.30},
        "codestral-latest": {"input": 0.30, "output": 0.90},
        "devstral-small-latest": {"input": 0.10, "output": 0.30},
        "open-mistral-nemo": {"input": 0.30, "output": 0.30},
        "pixtral-large-latest": {"input": 2.00, "output": 6.00},
    },
    "cohere": {
        "command-a": {"input": 2.50, "output": 10.00},
        "command-r-plus": {"input": 2.50, "output": 10.00},
        "command-r": {"input": 0.15, "output": 0.60},
        "command": {"input": 1.00, "output": 2.00},
    },
    "perplexity": {
        "sonar-reasoning-pro": {"input": 2.00, "output": 8.00},
        "sonar-reasoning": {"input": 1.00, "output": 5.00},
        "sonar-pro": {"input": 3.00, "output": 15.00},
        "sonar": {"input": 1.00, "output": 1.00},
        "sonar-deep-research": {"input": 2.00, "output": 8.00},
    },
    "xai": {
        "grok-4": {"input": 3.00, "output": 15.00},
        "grok-3": {"input": 3.00, "output": 15.00},
        "grok-3-mini": {"input": 0.30, "output": 0.50},
        "grok-3-fast": {"input": 5.00, "output": 25.00},
        "grok-3-mini-fast": {"input": 0.60, "output": 4.00},
        "grok-2-1212": {"input": 2.00, "output": 10.00},
    },
    "openrouter": {
        # OpenRouter charges vary by model, these are common defaults
        "default": {"input": 0.00, "output": 0.00},
    },
    "ollama": {
        # Local models - no cost
        "default": {"input": 0.00, "output": 0.00},
    },
}

# Default pricing for unknown models
DEFAULT_PRICING = {"input": 1.00, "output": 3.00}


def get_cost(
    provider: str,
    model: str,
    input_tokens: int,
    output_tokens: int,
) -> float:
    """Calculate cost in USD for a given request."""
    provider_prices = PROVIDER_PRICING.get(provider, {})
    model_prices = provider_prices.get(model, provider_prices.get("default", DEFAULT_PRICING))

    input_cost = (input_tokens / 1_000_000) * model_prices["input"]
    output_cost = (output_tokens / 1_000_000) * model_prices["output"]

    return round(input_cost + output_cost, 8)
