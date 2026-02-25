import { Header, Input, Selection, TextInput } from "@/components";
import { UseSettingsReturn } from "@/types";
import curl2Json, { ResultJSON } from "@bany/curl-to-json";
import { KeyIcon, TrashIcon, LinkIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components";
import { safeLocalStorage } from "@/lib";
import { useApiKeys } from "@/hooks/useApiKeys";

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
  selectedAIProvider,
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
  const mappedAiProviderId =
    STT_TO_AI_PROVIDER_MAP[selectedSttProvider?.provider] || null;

  // Check if the AI provider is from the same company AND has an API key set
  const sharedApiKey =
    mappedAiProviderId
      ? getApiKey(mappedAiProviderId) || null
      : null;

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

  return (
    <div className="space-y-3">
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

      {localSelectedProvider ? (
        <Header
          title={`Method: ${
            localSelectedProvider?.method || "Invalid"
          }, Endpoint: ${localSelectedProvider?.url || "Invalid"}`}
          description="If you want to use a different url or method, you can create a custom STT provider."
        />
      ) : null}

      {/* API Key section — show shared badge when reusing AI provider key */}
      {findKeyAndValue("api_key") ? (
        sharedApiKey ? (
          <div className="space-y-2">
            <Header
              title="API Key"
              description={`Using API key from your ${selectedAIProvider?.provider} AI provider — same company, no extra key needed.`}
            />
            <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-muted/50 border border-input/30 text-sm text-muted-foreground">
              <LinkIcon className="h-4 w-4 shrink-0 text-green-500" />
              <span>
                Linked to <strong>{selectedAIProvider?.provider}</strong> AI
                provider key
              </span>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <Header
              title="API Key"
              description={`Enter your ${providerDisplayName} API key for speech-to-text. Your key is stored locally and never shared.`}
            />

            <div className="space-y-2">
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
                          typeof value === "string"
                            ? value
                            : value.target.value,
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
                      if (
                        !apiKeyVar ||
                        !selectedSttProvider ||
                        isApiKeyEmpty()
                      )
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
          </div>
        )
      ) : null}

      <div className="space-y-4 mt-2">
        {sttVariables
          ?.filter(
            (variable) => variable.key !== findKeyAndValue("api_key")?.key
          )
          .map((variable) => {
            const getVariableValue = () => {
              if (!variable?.key || !selectedSttProvider?.variables) return "";
              return selectedSttProvider.variables[variable.key] || "";
            };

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
                  value={getVariableValue()}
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
    </div>
  );
};
