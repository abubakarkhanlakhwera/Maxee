import { AIProviders, STTProviders } from "./components";
import { useSettings } from "@/hooks";
import { PageLayout } from "@/layouts";
import { ApiKeysPanel } from "@/pages/api-keys";
import { Badge } from "@/components";
import { BrainCircuit, KeyRound, Mic2, SlidersHorizontal } from "lucide-react";

const DevSpace = () => {
  const settings = useSettings();
  const provider = settings.selectedAIProvider.provider || "Not selected";
  const sttProvider = settings.selectedSttProvider.provider || "Not selected";

  return (
    <PageLayout
      title="AI Setup"
      description="Connect providers, verify keys, and choose models before a live session."
    >
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <BrainCircuit className="mb-2 size-4 text-primary" />
          <div className="text-xs text-muted-foreground">AI provider</div>
          <div className="mt-1 text-sm font-semibold">{provider}</div>
        </div>
        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <Mic2 className="mb-2 size-4 text-primary" />
          <div className="text-xs text-muted-foreground">Speech provider</div>
          <div className="mt-1 text-sm font-semibold">{sttProvider}</div>
        </div>
        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <KeyRound className="mb-2 size-4 text-primary" />
          <div className="text-xs text-muted-foreground">Keys</div>
          <div className="mt-1 flex items-center gap-2 text-sm font-semibold">
            Local only <Badge variant="secondary">BYOK</Badge>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-muted/20 p-3">
          <SlidersHorizontal className="mb-2 size-4 text-primary" />
          <div className="text-xs text-muted-foreground">Advanced</div>
          <div className="mt-1 text-sm font-semibold">Custom providers below</div>
        </div>
      </div>

      <AIProviders {...settings} />
      <div className="space-y-3">
        <h2 className="text-lg font-semibold">API Keys</h2>
        <p className="text-sm text-muted-foreground">
          Keys stay on this device and are sent only to the selected provider
          when you make a request.
        </p>
        <ApiKeysPanel />
      </div>
      <STTProviders {...settings} />
    </PageLayout>
  );
};

export default DevSpace;
