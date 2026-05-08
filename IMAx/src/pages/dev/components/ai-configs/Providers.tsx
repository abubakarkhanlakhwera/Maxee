import { Button, Header, Selection, TextInput } from "@/components";
import { UseSettingsReturn } from "@/types";
import curl2Json, { ResultJSON } from "@bany/curl-to-json";
import { ShieldCheck, Loader2, XCircle, AlertTriangle } from "lucide-react";
import { useEffect, useState } from "react";
import { verifyProvider } from "@/lib/api";
import {
  getModelsForProvider,
  getModelSpecTags,
  type ModelOption,
} from "@/config/model-options.constants";
import { useApiKeys } from "@/hooks/useApiKeys";
import { useNavigate } from "react-router-dom";

export const Providers = ({
  allAiProviders,
  selectedAIProvider,
  onSetSelectedAIProvider,
  variables,
}: UseSettingsReturn) => {
  const [localSelectedProvider, setLocalSelectedProvider] =
    useState<ResultJSON | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    latency_ms?: number;
    error?: string;
  } | null>(null);
  const { getApiKey, hasApiKey } = useApiKeys();
  const navigate = useNavigate();

  useEffect(() => {
    if (selectedAIProvider?.provider) {
      const provider = allAiProviders?.find(
        (p) => p?.id === selectedAIProvider?.provider
      );
      if (provider) {
        const json = curl2Json(provider?.curl);
        setLocalSelectedProvider(json as ResultJSON);
      }
    }
  }, [selectedAIProvider?.provider]);

  const findKeyAndValue = (key: string) => {
    return variables?.find((v) => v?.key === key);
  };

  // Clear verify result when provider changes
  useEffect(() => {
    setVerifyResult(null);
  }, [selectedAIProvider?.provider]);

  const handleVerify = async () => {
    const providerKey = selectedAIProvider?.provider;
    if (!providerKey) return;
    const apiKey = getApiKey(providerKey);
    const model = selectedAIProvider?.variables?.model || "";
    if (!apiKey && providerKey !== "ollama") return;

    setVerifying(true);
    setVerifyResult(null);
    try {
      const result = await verifyProvider(providerKey, apiKey, model);
      setVerifyResult(result);
    } catch (e) {
      setVerifyResult({
        valid: false,
        error: e instanceof Error ? e.message : "Verification failed",
      });
    } finally {
      setVerifying(false);
    }
  };

  const currentProviderHasKey = selectedAIProvider?.provider
    ? hasApiKey(selectedAIProvider.provider) || selectedAIProvider.provider === "ollama"
    : false;

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Header
          title="Select AI Provider"
          description="Select your preferred AI service provider or custom providers to get started."
        />
        <Selection
          selected={selectedAIProvider?.provider}
          options={allAiProviders?.map((provider) => {
            const json = curl2Json(provider?.curl);
            return {
              label: provider?.isCustom
                ? json?.url || "Custom Provider"
                : provider?.id || "Custom Provider",
              value: provider?.id || "Custom Provider",
              isCustom: provider?.isCustom,
            };
          })}
          placeholder="Choose your AI provider"
          onChange={(value) => {
            const defaultModel = getModelsForProvider(value)[0]?.id || "";
            onSetSelectedAIProvider({
              provider: value,
              variables: {
                ...(selectedAIProvider?.variables || {}),
                ...(defaultModel ? { model: defaultModel } : {}),
              },
            });
          }}
        />
      </div>

      {localSelectedProvider ? (
        <Header
          title={`Method: ${
            localSelectedProvider?.method || "Invalid"
          }, Endpoint: ${localSelectedProvider?.url || "Invalid"}`}
          description="If you want to use different url or method, you can always create a custom provider."
        />
      ) : null}

      {/* API Key status indicator */}
      {selectedAIProvider?.provider && selectedAIProvider.provider !== "ollama" && (
        <div className="flex items-center gap-2">
          {currentProviderHasKey ? (
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-green-500" />
              <span className="text-xs text-green-500">API key configured</span>
              <Button
                onClick={handleVerify}
                disabled={verifying}
                variant="outline"
                size="sm"
                className="shrink-0 ml-2"
              >
                {verifying ? (
                  <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                ) : (
                  <ShieldCheck className="h-3 w-3 mr-1" />
                )}
                Verify
              </Button>
              {verifyResult && (
                <span className="flex items-center gap-1 text-xs ml-1">
                  {verifyResult.valid ? (
                    <>
                      <ShieldCheck className="h-3.5 w-3.5 text-green-500" />
                      <span className="text-green-500">
                        OK{verifyResult.latency_ms ? ` (${verifyResult.latency_ms}ms)` : ""}
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-3.5 w-3.5 text-red-500" />
                      <span className="text-red-500 max-w-xs truncate" title={verifyResult.error}>
                        {verifyResult.error || "Failed"}
                      </span>
                    </>
                  )}
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <span className="text-xs text-amber-500">No API key set</span>
              <Button
                onClick={() => navigate("/dev-space")}
                variant="outline"
                size="sm"
                className="shrink-0 ml-2"
              >
                <span className="text-xs">Add key below</span>
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="space-y-4 mt-2">
        {variables
          .filter(
            (variable) =>
              variable.key !== findKeyAndValue("api_key")?.key
          )
          .map((variable) => {
            const getVariableValue = () => {
              if (!variable?.key || !selectedAIProvider?.variables) return "";
              return selectedAIProvider.variables[variable.key] || "";
            };

            const providerLabel = allAiProviders?.find(
              (p) => p?.id === selectedAIProvider?.provider
            )?.isCustom
              ? "Custom Provider"
              : selectedAIProvider?.provider;

            // Render a dropdown for the "model" variable when models are available
            if (variable.key === "model") {
              const models = getModelsForProvider(selectedAIProvider?.provider || "");
              const currentValue = getVariableValue();

              if (models.length > 0) {
                return (
                  <div className="space-y-1" key={variable?.key}>
                    <Header
                      title={variable?.value || "Model"}
                      description={`Select a model for ${providerLabel}. Pricing shown per 1M tokens (input / output).`}
                    />
                    <Selection
                      selected={currentValue}
                      options={models.map((m: ModelOption) => ({
                        label: (() => {
                          const tags = getModelSpecTags(
                            selectedAIProvider?.provider || "",
                            m.id
                          );
                          const prefix = tags.length > 0 ? `(${tags.join(", ")}) ` : "";
                          if (m.inputPrice === 0 && m.outputPrice === 0) {
                            return `${prefix}${m.label} (local)`;
                          }
                          return `${prefix}${m.label} — $${m.inputPrice} / $${m.outputPrice}`;
                        })(),
                        value: m.id,
                      }))}
                      placeholder={`Choose a ${providerLabel} model`}
                      onChange={(value: string) => {
                        if (!variable?.key || !selectedAIProvider) return;
                        onSetSelectedAIProvider({
                          ...selectedAIProvider,
                          variables: {
                            ...selectedAIProvider.variables,
                            [variable.key]: value,
                          },
                        });
                      }}
                    />
                  </div>
                );
              }
            }

            return (
              <div className="space-y-1" key={variable?.key}>
                <Header
                  title={variable?.value || ""}
                  description={`add your preferred ${variable?.key?.replace(
                    /_/g,
                    " "
                  )} for ${providerLabel}`}
                />
                <TextInput
                  placeholder={`Enter ${providerLabel} ${variable?.key?.replace(/_/g, " ") || "value"}`}
                  value={getVariableValue()}
                  onChange={(value) => {
                    if (!variable?.key || !selectedAIProvider) return;

                    onSetSelectedAIProvider({
                      ...selectedAIProvider,
                      variables: {
                        ...selectedAIProvider.variables,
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
