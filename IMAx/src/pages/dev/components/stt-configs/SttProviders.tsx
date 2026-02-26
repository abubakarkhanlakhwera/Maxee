import { Header, Input, Selection, TextInput } from "@/components";
import { UseSettingsReturn } from "@/types";
import curl2Json, { ResultJSON } from "@bany/curl-to-json";
import { KeyIcon, TrashIcon, LinkIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components";
import { safeLocalStorage } from "@/lib";
import { useApiKeys } from "@/hooks/useApiKeys";
import { STT_MODELS } from "@/config/stt.constants"

const STT_VARS_CACHE_KEY = "imax_stt_provider_vars_cache";

/**
 * Maps STT provider IDs to their corresponding AI provider IDs (same company).
 * If the user already has an API key for the AI provider, reuse it for STT.
 */
const STT_TO_AI_PROVIDER_MAP: Record<string, string> = {
  "openai-whisper": "openai",
  groq: "groq",
  "google-stt": "gemini",
};

/** Load per-provider variable cache from localStorage */
const loadVarsCache = (): Record<string, Record<string, string>> => {
  const raw = safeLocalStorage.getItem(STT_VARS_CACHE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw);
    } catch {
      /* ignore */
    }
  }
  return {};
};

/** Save per-provider variable cache to localStorage */
const saveVarsCache = (cache: Record<string, Record<string, string>>) => {
  safeLocalStorage.setItem(STT_VARS_CACHE_KEY, JSON.stringify(cache));
};

export const SttProviders = ({
  allSttProviders,
  selectedSttProvider,
  onSetSelectedSttProvider,
  sttVariables,
}: UseSettingsReturn) => {
  const [localSelectedProvider, setLocalSelectedProvider] =
    useState<ResultJSON | null>(null);
  const { getApiKey } = useApiKeys();

  // Per-provider variable cache so API keys survive provider switches
  const varsCacheRef = useRef<Record<string, Record<string, string>>>(
    loadVarsCache()
  );

  // Keep cache in sync with current provider's variables
  useEffect(() => {
    if (selectedSttProvider?.provider && selectedSttProvider?.variables) {
      const hasValues = Object.values(selectedSttProvider.variables).some(
        (v) => v?.trim()
      );
      if (hasValues) {
        varsCacheRef.current[selectedSttProvider.provider] = {
          ...selectedSttProvider.variables,
        };
        saveVarsCache(varsCacheRef.current);
      }
    }
  }, [selectedSttProvider]);

  useEffect(() => {
    if (selectedSttProvider?.provider) {
      const provider = allSttProviders?.find(
        (p) => p?.id === selectedSttProvider?.provider
      );
      if (provider) {
        const json = curl2Json(provider?.curl);
        setLocalSelectedProvider(json as ResultJSON);
      }
    }
  }, [selectedSttProvider?.provider]);

  // --- Shared API key logic ---
  // Map the current STT provider to the AI provider that shares the same company
  const mappedAiProviderId =
    STT_TO_AI_PROVIDER_MAP[selectedSttProvider?.provider] || null;

  // Check if that AI provider has an API key set
  const sharedApiKey =
    mappedAiProviderId ? getApiKey(mappedAiProviderId) || null : null;

  // Auto-fill the STT API key from the AI provider when same company
  useEffect(() => {
    if (sharedApiKey && selectedSttProvider?.provider) {
      const apiKeyVar = sttVariables?.find((v) => v?.key === "api_key");
      if (apiKeyVar) {
        const currentSttKey =
          selectedSttProvider?.variables?.[apiKeyVar.key] || "";
        if (currentSttKey !== sharedApiKey) {
          onSetSelectedSttProvider({
            ...selectedSttProvider,
            variables: {
              ...selectedSttProvider.variables,
              [apiKeyVar.key]: sharedApiKey,
            },
          });
        }
      }
    }
  }, [sharedApiKey, selectedSttProvider?.provider, sttVariables]);

  const findKeyAndValue = (key: string) => {
    return sttVariables?.find((v) => v?.key === key);
  };

  const getApiKeyValue = () => {
    const apiKeyVar = findKeyAndValue("api_key");
    if (!apiKeyVar || !selectedSttProvider?.variables) return "";
    return selectedSttProvider?.variables?.[apiKeyVar.key] || "";
  };

  const isApiKeyEmpty = () => {
    return !getApiKeyValue().trim();
  };

  /** Switch provider – save current vars, restore cached vars for new provider */
  const handleProviderChange = (value: string) => {
    // Save current provider's variables to cache
    if (selectedSttProvider?.provider && selectedSttProvider?.variables) {
      varsCacheRef.current[selectedSttProvider.provider] = {
        ...selectedSttProvider.variables,
      };
      saveVarsCache(varsCacheRef.current);
    }

    // Restore cached variables for the new provider (includes API key if saved before)
    const cachedVars = varsCacheRef.current[value] || {};
    onSetSelectedSttProvider({
      provider: value,
      variables: cachedVars,
    });
  };

  const providerDisplayName = allSttProviders?.find(
    (p) => p?.id === selectedSttProvider?.provider
  )?.isCustom
    ? "Custom Provider"
    : selectedSttProvider?.provider;

  // ── Render helpers ────────────────────────────────────────────────

  /** 1. Model dropdown (only when provider has predefined models) */
  const renderModelSelector = () => {
    const models = STT_MODELS[selectedSttProvider?.provider] || [];
    const modelVar = findKeyAndValue("model");
    if (models.length === 0 || !modelVar) return null;

    const currentModel = selectedSttProvider?.variables?.[modelVar.key] || "";
    const defaultModel =
      models.find((m) => m.isDefault)?.value || models[0]?.value || "";
    const effectiveModel = currentModel || defaultModel;

    // Auto-persist default when nothing stored yet
    if (!currentModel && defaultModel && selectedSttProvider) {
      setTimeout(() => {
        onSetSelectedSttProvider({
          ...selectedSttProvider,
          variables: {
            ...selectedSttProvider.variables,
            [modelVar.key]: defaultModel,
          },
        });
      }, 0);
    }

    return (
      <div className="space-y-2">
        <Header
          title="Model"
          description={`Select the ${providerDisplayName} model to use for transcription.`}
        />
        <Selection
          selected={effectiveModel}
          options={models.map((m) => ({
            label: `${m.label} (${m.value})`,
            value: m.value,
          }))}
          placeholder="Choose a model"
          onChange={(value) => {
            if (!modelVar?.key || !selectedSttProvider) return;
            onSetSelectedSttProvider({
              ...selectedSttProvider,
              variables: {
                ...selectedSttProvider.variables,
                [modelVar.key]: value,
              },
            });
          }}
        />
      </div>
    );
  };

  /** 2. API Key section — shared badge when reusing AI provider key, else manual input */
  const renderApiKey = () => {
    if (!findKeyAndValue("api_key")) return null;

    // Shared key from the same-company AI provider
    if (sharedApiKey) {
      return (
        <div className="space-y-2">
          <Header
            title="API Key"
            description={`Using API key from your ${mappedAiProviderId} AI provider — same company, no extra key needed.`}
          />
          <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-muted/50 border border-input/30 text-sm text-muted-foreground">
            <LinkIcon className="h-4 w-4 shrink-0 text-green-500" />
            <span>
              Linked to <strong>{mappedAiProviderId}</strong> AI provider key
            </span>
          </div>
        </div>
      );
    }

    // Manual key entry
    return (
      <div className="space-y-2">
        <Header
          title="API Key"
          description={`Enter your ${providerDisplayName} API key for speech-to-text. Your key is stored locally and never shared.`}
        />
        <div className="flex gap-2">
          <Input
            type="password"
            placeholder="**********"
            value={getApiKeyValue()}
            onChange={(value) => {
              const apiKeyVar = findKeyAndValue("api_key");
              if (!apiKeyVar || !selectedSttProvider) return;
              onSetSelectedSttProvider({
                ...selectedSttProvider,
                variables: {
                  ...selectedSttProvider.variables,
                  [apiKeyVar.key]:
                    typeof value === "string" ? value : value.target.value,
                },
              });
            }}
            onKeyDown={(e) => {
              const apiKeyVar = findKeyAndValue("api_key");
              if (!apiKeyVar || !selectedSttProvider) return;
              onSetSelectedSttProvider({
                ...selectedSttProvider,
                variables: {
                  ...selectedSttProvider.variables,
                  [apiKeyVar.key]: (e.target as HTMLInputElement).value,
                },
              });
            }}
            disabled={false}
            className="flex-1 h-11 border-1 border-input/50 focus:border-primary/50 transition-colors"
          />
          {isApiKeyEmpty() ? (
            <Button
              onClick={() => {
                const apiKeyVar = findKeyAndValue("api_key");
                if (!apiKeyVar || !selectedSttProvider || isApiKeyEmpty())
                  return;
                onSetSelectedSttProvider({
                  ...selectedSttProvider,
                  variables: {
                    ...selectedSttProvider.variables,
                    [apiKeyVar.key]: getApiKeyValue(),
                  },
                });
              }}
              disabled={isApiKeyEmpty()}
              size="icon"
              className="shrink-0 h-11 w-11"
              title="Submit API Key"
            >
              <KeyIcon className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              onClick={() => {
                const apiKeyVar = findKeyAndValue("api_key");
                if (!apiKeyVar || !selectedSttProvider) return;
                onSetSelectedSttProvider({
                  ...selectedSttProvider,
                  variables: {
                    ...selectedSttProvider.variables,
                    [apiKeyVar.key]: "",
                  },
                });
              }}
              size="icon"
              variant="destructive"
              className="shrink-0 h-11 w-11"
              title="Remove API Key"
            >
              <TrashIcon className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    );
  };

  /** 3. Extra variables (excluding api_key + model when dropdown is shown) */
  const renderExtraVars = () => {
    const models = STT_MODELS[selectedSttProvider?.provider] || [];
    const filtered = sttVariables?.filter((variable) => {
      if (variable.key === findKeyAndValue("api_key")?.key) return false;
      if (models.length > 0 && variable.key === "model") return false;
      return true;
    });

    if (!filtered || filtered.length === 0) return null;

    return (
      <div className="space-y-4">
        {filtered.map((variable) => {
          const val =
            variable?.key && selectedSttProvider?.variables
              ? selectedSttProvider.variables[variable.key] || ""
              : "";
          return (
            <div className="space-y-1" key={variable?.key}>
              <Header
                title={variable?.value || ""}
                description={`Add your preferred ${variable?.key?.replace(
                  /_/g,
                  " "
                )} for ${providerDisplayName}`}
              />
              <TextInput
                placeholder={`Enter ${providerDisplayName} ${variable?.key?.replace(/_/g, " ") || "value"}`}
                value={val}
                onChange={(value) => {
                  if (!variable?.key || !selectedSttProvider) return;
                  onSetSelectedSttProvider({
                    ...selectedSttProvider,
                    variables: {
                      ...selectedSttProvider.variables,
                      [variable.key]: value,
                    },
                  });
                }}
              />
            </div>
          );
        })}
      </div>
    );
  };

  // ── Render ────────────────────────────────────────────────────────

  return (
    <div className="space-y-4">
      {/* Step 1: Select provider */}
      <div className="space-y-2">
        <Header
          title="Select STT Provider"
          description="Select your preferred Speech-to-Text provider for voice input transcription."
        />
        <Selection
          selected={selectedSttProvider?.provider}
          options={allSttProviders?.map((provider) => {
            const json = curl2Json(provider?.curl);
            return {
              label: provider?.isCustom
                ? json?.url || "Custom Provider"
                : provider?.id || "Custom Provider",
              value: provider?.id || "Custom Provider",
              isCustom: provider?.isCustom,
            };
          })}
          placeholder="Choose your STT provider"
          onChange={handleProviderChange}
        />
      </div>

      {/* Step 2: Select model */}
      {renderModelSelector()}

      {/* Step 3: API key */}
      {renderApiKey()}

      {/* Endpoint info (collapsed / secondary) */}
      {localSelectedProvider ? (
        <p className="text-xs text-muted-foreground">
          <span className="font-medium text-foreground/70">Endpoint:</span>{" "}
          {localSelectedProvider?.method || "POST"}{" "}
          {localSelectedProvider?.url || "—"}
        </p>
      ) : null}

      {/* Step 4: Other variables */}
      {renderExtraVars()}
    </div>
  );
};
