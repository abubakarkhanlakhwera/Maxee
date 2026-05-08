import { useState } from "react";
import { Button, Input } from "@/components";
import { PageLayout } from "@/layouts";
import { useApiKeys } from "@/hooks/useApiKeys";
import { AI_PROVIDERS } from "@/config";
import { verifyProvider } from "@/lib/api";
import {
  KeyIcon,
  TrashIcon,
  ShieldCheck,
  Loader2,
  XCircle,
  CheckCircle2,
} from "lucide-react";
import { getModelsForProvider } from "@/config/model-options.constants";

/** Map provider id → display name */
const PROVIDER_DISPLAY: Record<string, { name: string; description: string }> = {
  openai: {
    name: "OpenAI",
    description: "GPT-5.5, GPT-5.4, GPT-4.1, o3 and more",
  },
  claude: {
    name: "Anthropic (Claude)",
    description: "Claude Opus, Sonnet, Haiku",
  },
  grok: {
    name: "xAI (Grok)",
    description: "Grok 4.3 and Grok 4.20 models",
  },
  gemini: {
    name: "Google Gemini",
    description: "Gemini 3.1, 3, and 2.5 Pro/Flash",
  },
  mistral: {
    name: "Mistral AI",
    description: "Mistral Large, Codestral, Magistral",
  },
  cohere: {
    name: "Cohere",
    description: "Command A, Command R models",
  },
  groq: {
    name: "Groq",
    description: "Ultra-fast inference — Llama, GPT-OSS",
  },
  perplexity: {
    name: "Perplexity",
    description: "Sonar search-augmented models",
  },
  openrouter: {
    name: "OpenRouter",
    description: "Multi-provider gateway",
  },
  ollama: {
    name: "Ollama (Local)",
    description: "Local models — no API key needed",
  },
};

const PROVIDER_VERIFY_MODELS: Record<string, string> = {
  openai: "gpt-4.1-mini",
  claude: "claude-haiku-4-5",
  grok: "grok-4.3",
  gemini: "gemini-2.5-flash",
  mistral: "mistral-small-latest",
  cohere: "command-r",
  groq: "llama-3.1-8b-instant",
  perplexity: "sonar",
  openrouter: "openai/gpt-4.1-mini",
};

type VerifyState = {
  loading: boolean;
  result: { valid: boolean; latency_ms?: number; error?: string } | null;
};

export const ApiKeysPanel = () => {
  const { getApiKey, setApiKey } = useApiKeys();
  const [verifyStates, setVerifyStates] = useState<Record<string, VerifyState>>({});
  const [editingKeys, setEditingKeys] = useState<Record<string, string>>({});

  // Get the list of built-in providers
  const providers = AI_PROVIDERS;

  // Reset verify state when a key changes
  const clearVerify = (providerId: string) => {
    setVerifyStates((prev) => {
      const next = { ...prev };
      delete next[providerId];
      return next;
    });
  };

  const getEditingValue = (providerId: string) => {
    if (editingKeys[providerId] !== undefined) return editingKeys[providerId];
    return getApiKey(providerId);
  };

  const handleKeyChange = (providerId: string, value: string) => {
    setEditingKeys((prev) => ({ ...prev, [providerId]: value }));
    clearVerify(providerId);
  };

  const handleSaveKey = (providerId: string) => {
    const value = editingKeys[providerId];
    if (value !== undefined) {
      setApiKey(providerId, value);
      setEditingKeys((prev) => {
        const next = { ...prev };
        delete next[providerId];
        return next;
      });
    }
  };

  const handleRemoveKey = (providerId: string) => {
    setApiKey(providerId, "");
    setEditingKeys((prev) => {
      const next = { ...prev };
      delete next[providerId];
      return next;
    });
    clearVerify(providerId);
  };

  const handleVerify = async (providerId: string) => {
    const apiKey = getApiKey(providerId);
    if (!apiKey) return;

    setVerifyStates((prev) => ({
      ...prev,
      [providerId]: { loading: true, result: null },
    }));

    try {
      // Verify with an inexpensive model instead of the default flagship model.
      const models = getModelsForProvider(providerId);
      const model = PROVIDER_VERIFY_MODELS[providerId] || models[0]?.id || "";
      const result = await verifyProvider(providerId, apiKey, model);
      setVerifyStates((prev) => ({
        ...prev,
        [providerId]: { loading: false, result },
      }));
    } catch (e) {
      setVerifyStates((prev) => ({
        ...prev,
        [providerId]: {
          loading: false,
          result: {
            valid: false,
            error: e instanceof Error ? e.message : "Verification failed",
          },
        },
      }));
    }
  };

  return (
    <div className="space-y-4">
        {providers.map((provider) => {
          const info = PROVIDER_DISPLAY[provider.id] || {
            name: provider.id,
            description: "",
          };
          const storedKey = getApiKey(provider.id);
          const currentValue = getEditingValue(provider.id);
          const isLocal = provider.id === "ollama";
          const isDirty = editingKeys[provider.id] !== undefined && editingKeys[provider.id] !== storedKey;
          const verifyState = verifyStates[provider.id];

          return (
            <div
              key={provider.id}
              className="rounded-xl border border-input/50 p-4 space-y-3"
            >
              {/* Provider header row */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold">{info.name}</span>
                      {storedKey && !isLocal ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-green-500" />
                      ) : null}
                    </div>
                    <span className="text-xs text-muted-foreground">{info.description}</span>
                  </div>
                </div>

                {/* Verify button */}
                {storedKey && !isLocal && (
                  <Button
                    onClick={() => handleVerify(provider.id)}
                    disabled={verifyState?.loading}
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                  >
                    {verifyState?.loading ? (
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                    ) : (
                      <ShieldCheck className="h-3 w-3 mr-1" />
                    )}
                    Verify
                  </Button>
                )}
              </div>

              {/* API key input */}
              {!isLocal && (
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <Input
                      type="password"
                      placeholder={storedKey ? "••••••••••••" : `Enter your ${info.name} API key`}
                      value={currentValue}
                      onChange={(value) =>
                        handleKeyChange(
                          provider.id,
                          typeof value === "string" ? value : value.target.value
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveKey(provider.id);
                      }}
                      disabled={false}
                      className="flex-1 h-10 border border-input/50 focus:border-primary/50 transition-colors"
                    />
                    {isDirty ? (
                      <Button
                        onClick={() => handleSaveKey(provider.id)}
                        size="icon"
                        className="shrink-0 h-10 w-10"
                        title="Save API Key"
                      >
                        <KeyIcon className="h-4 w-4" />
                      </Button>
                    ) : storedKey ? (
                      <Button
                        onClick={() => handleRemoveKey(provider.id)}
                        size="icon"
                        variant="destructive"
                        className="shrink-0 h-10 w-10"
                        title="Remove API Key"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>

                  {/* Verify result */}
                  {verifyState?.result && (
                    <span className="flex items-center gap-1 text-xs">
                      {verifyState.result.valid ? (
                        <>
                          <ShieldCheck className="h-3.5 w-3.5 text-green-500" />
                          <span className="text-green-500">
                            Verified
                            {verifyState.result.latency_ms
                              ? ` (${verifyState.result.latency_ms}ms)`
                              : ""}
                          </span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-3.5 w-3.5 text-red-500" />
                          <span
                            className="text-red-500 max-w-xs truncate"
                            title={verifyState.result.error}
                          >
                            {verifyState.result.error || "Verification failed"}
                          </span>
                        </>
                      )}
                    </span>
                  )}
                </div>
              )}

              {isLocal && (
                <p className="text-xs text-muted-foreground italic">
                  Ollama runs locally — no API key required. Make sure the Ollama
                  server is running at http://localhost:11434.
                </p>
              )}
            </div>
          );
        })}
    </div>
  );
};

const ApiKeys = () => {
  return (
    <PageLayout
      title="AI Setup"
      description="Manage provider keys, model access, and local-only credentials."
    >
      <ApiKeysPanel />
    </PageLayout>
  );
};

export default ApiKeys;
