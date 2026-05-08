/**
 * Model options per AI provider for the Dev Space dropdown.
 * Pricing data is per 1M tokens in USD and mirrors backend/config/pricing.py.
 */

export interface ModelOption {
  /** Model ID sent to the API */
  id: string;
  /** Display label in the dropdown */
  label: string;
  /** Cost per 1M input tokens (USD) */
  inputPrice: number;
  /** Cost per 1M output tokens (USD) */
  outputPrice: number;
}

export type ModelSpecTag = "fast" | "vision" | "reasoning" | "search";

export const PROVIDER_MODELS: Record<string, ModelOption[]> = {
  /* ───────────────────────── OpenAI ───────────────────────── */
  openai: [
    // Current flagship/reasoning families
    { id: "gpt-5.5",       label: "openai/gpt-5.5",       inputPrice: 5.00,  outputPrice: 30.00 },
    { id: "gpt-5.5-pro",   label: "openai/gpt-5.5-pro",   inputPrice: 30.00, outputPrice: 180.00 },
    { id: "gpt-5.4",       label: "openai/gpt-5.4",       inputPrice: 2.50,  outputPrice: 15.00 },
    { id: "gpt-5.4-mini",  label: "openai/gpt-5.4-mini",  inputPrice: 0.75,  outputPrice: 4.50  },
    { id: "gpt-5.4-nano",  label: "openai/gpt-5.4-nano",  inputPrice: 0.20,  outputPrice: 1.25  },
    { id: "gpt-5.2",       label: "openai/gpt-5.2",       inputPrice: 1.75,  outputPrice: 14.00 },
    { id: "gpt-5.1",       label: "openai/gpt-5.1",       inputPrice: 1.25,  outputPrice: 10.00 },
    { id: "gpt-5",         label: "openai/gpt-5",         inputPrice: 1.25,  outputPrice: 10.00 },
    { id: "gpt-5-mini",    label: "openai/gpt-5-mini",    inputPrice: 0.25,  outputPrice: 2.00  },
    { id: "gpt-5-nano",    label: "openai/gpt-5-nano",    inputPrice: 0.05,  outputPrice: 0.40  },
    // GPT-4.1 family
    { id: "gpt-4.1",       label: "openai/gpt-4.1",       inputPrice: 2.00,  outputPrice: 8.00  },
    { id: "gpt-4.1-mini",  label: "openai/gpt-4.1-mini",  inputPrice: 0.40,  outputPrice: 1.60  },
    { id: "gpt-4.1-nano",  label: "openai/gpt-4.1-nano",  inputPrice: 0.10,  outputPrice: 0.40  },
    // GPT-4o family
    { id: "gpt-4o",        label: "openai/gpt-4o",        inputPrice: 2.50,  outputPrice: 10.00 },
    { id: "gpt-4o-mini",   label: "openai/gpt-4o-mini",   inputPrice: 0.15,  outputPrice: 0.60  },
    // Reasoning models
    { id: "o3",            label: "openai/o3",            inputPrice: 2.00,  outputPrice: 8.00  },
    { id: "o3-mini",       label: "openai/o3-mini",       inputPrice: 1.10,  outputPrice: 4.40  },
    { id: "o4-mini",       label: "openai/o4-mini",       inputPrice: 1.10,  outputPrice: 4.40  },
    { id: "o1",            label: "openai/o1",            inputPrice: 15.00, outputPrice: 60.00 },
  ],

  /* ───────────────────── Anthropic ────────────────────── */
  claude: [
    { id: "claude-opus-4-7",   label: "anthropic/claude-opus-4-7",   inputPrice: 5.00,  outputPrice: 25.00 },
    { id: "claude-opus-4-6",   label: "anthropic/claude-opus-4-6",   inputPrice: 5.00,  outputPrice: 25.00 },
    { id: "claude-sonnet-4-6", label: "anthropic/claude-sonnet-4-6", inputPrice: 3.00,  outputPrice: 15.00 },
    { id: "claude-haiku-4-5",  label: "anthropic/claude-haiku-4-5",  inputPrice: 1.00,  outputPrice: 5.00  },
  ],

  /* ──────────────────── xAI / Grok ───────────────────── */
  grok: [
    { id: "grok-4.3",                         label: "xai/grok-4.3",                         inputPrice: 1.25, outputPrice: 2.50 },
    { id: "grok-4.20-multi-agent-0309",       label: "xai/grok-4.20-multi-agent",             inputPrice: 1.25, outputPrice: 2.50 },
    { id: "grok-4.20-0309-reasoning",         label: "xai/grok-4.20-reasoning",               inputPrice: 1.25, outputPrice: 2.50 },
    { id: "grok-4.20-0309-non-reasoning",     label: "xai/grok-4.20-non-reasoning",           inputPrice: 1.25, outputPrice: 2.50 },
    { id: "grok-4-1-fast-reasoning",          label: "xai/grok-4.1-fast-reasoning (retiring)", inputPrice: 0.20, outputPrice: 0.50 },
    { id: "grok-4-1-fast-non-reasoning",      label: "xai/grok-4.1-fast-non-reasoning (retiring)", inputPrice: 0.20, outputPrice: 0.50 },
  ],

  /* ──────────────────── Google Gemini ─────────────────── */
  gemini: [
    // Gemini 3 (preview)
    { id: "gemini-3.1-pro-preview", label: "google/gemini-3.1-pro-preview", inputPrice: 2.00,  outputPrice: 12.00 },
    { id: "gemini-3.1-flash-lite-preview", label: "google/gemini-3.1-flash-lite-preview", inputPrice: 0.25, outputPrice: 1.50 },
    { id: "gemini-3-pro-preview",   label: "google/gemini-3-pro-preview",   inputPrice: 2.00,  outputPrice: 12.00 },
    { id: "gemini-3-flash-preview", label: "google/gemini-3-flash-preview", inputPrice: 0.50,  outputPrice: 3.00  },
    // Gemini 2.5 (stable)
    { id: "gemini-2.5-pro",        label: "google/gemini-2.5-pro",         inputPrice: 1.25,  outputPrice: 10.00 },
    { id: "gemini-2.5-flash",      label: "google/gemini-2.5-flash",       inputPrice: 0.30,  outputPrice: 2.50  },
    { id: "gemini-2.5-flash-lite", label: "google/gemini-2.5-flash-lite",  inputPrice: 0.15,  outputPrice: 0.60  },
  ],

  /* ──────────────────── Mistral AI ───────────────────── */
  mistral: [
    // Frontier generalist
    { id: "mistral-large-latest",     label: "mistral/mistral-large-latest",     inputPrice: 0.50,  outputPrice: 1.50  },
    { id: "mistral-medium-latest",    label: "mistral/mistral-medium-latest",    inputPrice: 0.40,  outputPrice: 2.00  },
    { id: "mistral-small-latest",     label: "mistral/mistral-small-latest",     inputPrice: 0.10,  outputPrice: 0.30  },
    // Reasoning
    { id: "magistral-medium-latest",  label: "mistral/magistral-medium-latest",  inputPrice: 2.00,  outputPrice: 5.00  },
    { id: "magistral-small-latest",   label: "mistral/magistral-small-latest",   inputPrice: 0.50,  outputPrice: 1.50  },
    // Code
    { id: "codestral-latest",        label: "mistral/codestral-latest",          inputPrice: 0.30,  outputPrice: 0.90  },
  ],

  /* ───────────────────── Cohere ──────────────────────── */
  cohere: [
    { id: "command-a-03-2025",         label: "cohere/command-a",              inputPrice: 2.50,  outputPrice: 10.00 },
    { id: "command-a-reasoning-08-2025", label: "cohere/command-a-reasoning", inputPrice: 2.50,  outputPrice: 10.00 },
    { id: "command-a-vision-07-2025",  label: "cohere/command-a-vision",       inputPrice: 2.50,  outputPrice: 10.00 },
    { id: "command-r7b-12-2024",       label: "cohere/command-r7b",            inputPrice: 0.0375, outputPrice: 0.15 },
    { id: "command-r-08-2024",         label: "cohere/command-r",              inputPrice: 0.15,  outputPrice: 0.60  },
    { id: "command-r-plus-08-2024",    label: "cohere/command-r-plus",         inputPrice: 2.50,  outputPrice: 10.00 },
  ],

  /* ───────────────────── Groq ────────────────────────── */
  groq: [
    // Production
    { id: "llama-3.3-70b-versatile",   label: "groq/llama-3.3-70b-versatile",   inputPrice: 0.59,   outputPrice: 0.79  },
    { id: "llama-3.1-8b-instant",      label: "groq/llama-3.1-8b-instant",      inputPrice: 0.05,   outputPrice: 0.08  },
    { id: "openai/gpt-oss-120b",       label: "groq/gpt-oss-120b",              inputPrice: 0.15,   outputPrice: 0.60  },
    { id: "openai/gpt-oss-20b",        label: "groq/gpt-oss-20b",               inputPrice: 0.075,  outputPrice: 0.30  },
    { id: "openai/gpt-oss-safeguard-20b", label: "groq/gpt-oss-safeguard-20b",  inputPrice: 0.075,  outputPrice: 0.30  },
    // Preview
    { id: "meta-llama/llama-4-scout-17b-16e-instruct", label: "groq/llama-4-scout", inputPrice: 0.11, outputPrice: 0.34 },
    { id: "qwen/qwen3-32b",           label: "groq/qwen3-32b",                  inputPrice: 0.29,   outputPrice: 0.59  },
    { id: "moonshotai/kimi-k2-instruct-0905", label: "groq/kimi-k2",            inputPrice: 1.00,   outputPrice: 3.00  },
  ],

  /* ──────────────────── Perplexity ───────────────────── */
  perplexity: [
    { id: "sonar",               label: "perplexity/sonar",               inputPrice: 1.00,  outputPrice: 1.00  },
    { id: "sonar-pro",           label: "perplexity/sonar-pro",           inputPrice: 3.00,  outputPrice: 15.00 },
    { id: "sonar-reasoning-pro", label: "perplexity/sonar-reasoning-pro", inputPrice: 2.00,  outputPrice: 8.00  },
    { id: "sonar-deep-research", label: "perplexity/sonar-deep-research", inputPrice: 2.00,  outputPrice: 8.00  },
  ],

  /* ──────────────────── OpenRouter ───────────────────── */
  openrouter: [
    // OpenAI
    { id: "openai/gpt-5.5",            label: "openai/gpt-5.5",              inputPrice: 5.00,  outputPrice: 30.00 },
    { id: "openai/gpt-5.5-pro",        label: "openai/gpt-5.5-pro",          inputPrice: 30.00, outputPrice: 180.00 },
    { id: "openai/gpt-5.4",            label: "openai/gpt-5.4",              inputPrice: 2.50,  outputPrice: 15.00 },
    { id: "openai/gpt-5.4-mini",       label: "openai/gpt-5.4-mini",         inputPrice: 0.75,  outputPrice: 4.50  },
    { id: "openai/gpt-5.4-nano",       label: "openai/gpt-5.4-nano",         inputPrice: 0.20,  outputPrice: 1.25  },
    { id: "openai/gpt-5.2",            label: "openai/gpt-5.2",              inputPrice: 1.75,  outputPrice: 14.00 },
    { id: "openai/gpt-5.1",            label: "openai/gpt-5.1",              inputPrice: 1.25,  outputPrice: 10.00 },
    { id: "openai/gpt-5",              label: "openai/gpt-5",                inputPrice: 1.25,  outputPrice: 10.00 },
    { id: "openai/gpt-5-mini",         label: "openai/gpt-5-mini",           inputPrice: 0.25,  outputPrice: 2.00  },
    { id: "openai/gpt-5-nano",         label: "openai/gpt-5-nano",           inputPrice: 0.05,  outputPrice: 0.40  },
    { id: "openai/gpt-4o",             label: "openai/gpt-4o",               inputPrice: 2.50,  outputPrice: 10.00 },
    { id: "openai/gpt-4.1",            label: "openai/gpt-4.1",              inputPrice: 2.00,  outputPrice: 8.00  },
    { id: "openai/gpt-4.1-mini",       label: "openai/gpt-4.1-mini",         inputPrice: 0.40,  outputPrice: 1.60  },
    { id: "openai/o3",                 label: "openai/o3",                    inputPrice: 2.00,  outputPrice: 8.00  },
    { id: "openai/o4-mini",            label: "openai/o4-mini",               inputPrice: 1.10,  outputPrice: 4.40  },
    // Anthropic
    { id: "anthropic/claude-opus-4-7",   label: "anthropic/claude-opus-4-7",   inputPrice: 5.00,  outputPrice: 25.00 },
    { id: "anthropic/claude-opus-4-6",   label: "anthropic/claude-opus-4-6",   inputPrice: 5.00,  outputPrice: 25.00 },
    { id: "anthropic/claude-sonnet-4-6", label: "anthropic/claude-sonnet-4-6", inputPrice: 3.00,  outputPrice: 15.00 },
    { id: "anthropic/claude-haiku-4-5",  label: "anthropic/claude-haiku-4-5",  inputPrice: 1.00,  outputPrice: 5.00  },
    // Google
    { id: "google/gemini-2.5-pro",       label: "google/gemini-2.5-pro",      inputPrice: 1.25,  outputPrice: 10.00 },
    { id: "google/gemini-2.5-flash",     label: "google/gemini-2.5-flash",    inputPrice: 0.30,  outputPrice: 2.50  },
    { id: "google/gemini-3.1-pro-preview", label: "google/gemini-3.1-pro-preview", inputPrice: 2.00, outputPrice: 12.00 },
    { id: "google/gemini-3-flash-preview", label: "google/gemini-3-flash-preview", inputPrice: 0.50, outputPrice: 3.00 },
    // xAI
    { id: "xai/grok-4.3",                  label: "xai/grok-4.3",             inputPrice: 1.25, outputPrice: 2.50 },
    { id: "xai/grok-4.20-0309-reasoning",  label: "xai/grok-4.20-reasoning",  inputPrice: 1.25, outputPrice: 2.50 },
    // Mistral
    { id: "mistralai/mistral-large-latest", label: "mistral/mistral-large-latest", inputPrice: 0.50, outputPrice: 1.50 },
    // DeepSeek
    { id: "deepseek/deepseek-r1",       label: "deepseek/deepseek-r1",        inputPrice: 0.55,  outputPrice: 2.19  },
    { id: "deepseek/deepseek-chat",     label: "deepseek/deepseek-chat",      inputPrice: 0.14,  outputPrice: 0.28  },
  ],

  /* ───────────────────── Ollama (local) ─────────────── */
  ollama: [
    { id: "llama3.3",     label: "llama3.3 (70B)",     inputPrice: 0, outputPrice: 0 },
    { id: "llama3.1",     label: "llama3.1 (8B)",      inputPrice: 0, outputPrice: 0 },
    { id: "mistral",      label: "mistral (7B)",       inputPrice: 0, outputPrice: 0 },
    { id: "mixtral",      label: "mixtral (8x7B)",     inputPrice: 0, outputPrice: 0 },
    { id: "codellama",    label: "codellama",          inputPrice: 0, outputPrice: 0 },
    { id: "qwen3",        label: "qwen3",              inputPrice: 0, outputPrice: 0 },
    { id: "gemma3",       label: "gemma3",             inputPrice: 0, outputPrice: 0 },
    { id: "deepseek-r1",  label: "deepseek-r1",        inputPrice: 0, outputPrice: 0 },
    { id: "phi4",         label: "phi4",               inputPrice: 0, outputPrice: 0 },
  ],
};

const FAST_TAG_PATTERN =
  /(^|[-_/\.])(mini|nano|flash|haiku|instant|lite|small|r7b|8b|20b|fast)([-_/\.]|$)/;

/**
 * Infer model specification tags shown in the Dev Space model dropdown.
 * Tags are display-only hints: (fast, vision, reasoning, search).
 */
export function getModelSpecTags(providerId: string, modelId: string): ModelSpecTag[] {
  const provider = (providerId || "").toLowerCase();
  const id = (modelId || "").toLowerCase();
  const tags: ModelSpecTag[] = [];

  const addTag = (tag: ModelSpecTag) => {
    if (!tags.includes(tag)) tags.push(tag);
  };

  // Fast/low-latency oriented model families.
  if (FAST_TAG_PATTERN.test(id)) {
    addTag("fast");
  }

  // Vision-capable families commonly used in this app.
  if (
    id.includes("vision") ||
    id.includes("gpt-4o") ||
    id.includes("llama-4") ||
    id.includes("gemini")
  ) {
    addTag("vision");
  }

  // Reasoning-capable families.
  const openAiReasoning = ["o1", "o3", "o4", "gpt-5"].some((p) => id.startsWith(p));
  if (
    openAiReasoning ||
    id.includes("reasoning") ||
    id.includes("deepseek-r1") ||
    id.includes("/r1") ||
    id.includes("magistral") ||
    id.includes("grok-4.20") ||
    id.includes("grok-4.3") ||
    id.includes("multi-agent")
  ) {
    addTag("reasoning");
  }

  // Web-search capable experiences.
  if (provider === "perplexity" || id.includes("sonar") || id.includes("deep-research")) {
    addTag("search");
  }
  if (provider === "openai" && !id.startsWith("o1")) {
    addTag("search");
  }

  return tags;
}

/** Get model options for a given provider ID */
export function getModelsForProvider(providerId: string): ModelOption[] {
  return PROVIDER_MODELS[providerId] ?? [];
}
