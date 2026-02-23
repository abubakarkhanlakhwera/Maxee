"""
AI Provider pricing data - cost per 1M tokens (input/output).
Updated regularly. All prices in USD.
"""

PROVIDER_PRICING: dict[str, dict[str, dict[str, float]]] = {
    "openai": {
        "gpt-4o": {"input": 2.50, "output": 10.00},
        "gpt-4o-mini": {"input": 0.15, "output": 0.60},
        "gpt-4-turbo": {"input": 10.00, "output": 30.00},
        "gpt-4": {"input": 30.00, "output": 60.00},
        "gpt-3.5-turbo": {"input": 0.50, "output": 1.50},
        "o1": {"input": 15.00, "output": 60.00},
        "o1-mini": {"input": 3.00, "output": 12.00},
        "o3-mini": {"input": 1.10, "output": 4.40},
    },
    "anthropic": {
        "claude-sonnet-4-20250514": {"input": 3.00, "output": 15.00},
        "claude-3-5-sonnet-20241022": {"input": 3.00, "output": 15.00},
        "claude-3-5-haiku-20241022": {"input": 0.80, "output": 4.00},
        "claude-3-opus-20240229": {"input": 15.00, "output": 75.00},
        "claude-3-haiku-20240307": {"input": 0.25, "output": 1.25},
    },
    "google": {
        "gemini-2.0-flash": {"input": 0.10, "output": 0.40},
        "gemini-1.5-pro": {"input": 1.25, "output": 5.00},
        "gemini-1.5-flash": {"input": 0.075, "output": 0.30},
    },
    "groq": {
        "llama-3.3-70b-versatile": {"input": 0.59, "output": 0.79},
        "llama-3.1-8b-instant": {"input": 0.05, "output": 0.08},
        "mixtral-8x7b-32768": {"input": 0.24, "output": 0.24},
        "gemma2-9b-it": {"input": 0.20, "output": 0.20},
    },
    "mistral": {
        "mistral-large-latest": {"input": 2.00, "output": 6.00},
        "mistral-small-latest": {"input": 0.20, "output": 0.60},
        "codestral-latest": {"input": 0.30, "output": 0.90},
        "open-mistral-nemo": {"input": 0.15, "output": 0.15},
    },
    "cohere": {
        "command-r-plus": {"input": 2.50, "output": 10.00},
        "command-r": {"input": 0.15, "output": 0.60},
        "command-light": {"input": 0.30, "output": 0.60},
    },
    "perplexity": {
        "sonar-pro": {"input": 3.00, "output": 15.00},
        "sonar": {"input": 1.00, "output": 1.00},
    },
    "openrouter": {
        # OpenRouter charges vary by model, these are defaults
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
