import { Header } from "@/components";
import { UseSettingsReturn } from "@/types";
import { Providers } from "./Providers";
import { CustomProviders } from "./CustomProvider";
import { ChevronDown } from "lucide-react";

export const AIProviders = (settings: UseSettingsReturn) => {
  return (
    <div id="ai-providers" className="space-y-3">
      <Header
        title="AI Providers"
        description="Choose the model provider used by live sessions and quick actions."
        isMainTitle
      />

      <Providers {...settings} />

      <details className="group rounded-xl border border-border bg-muted/10 p-3">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
          Advanced custom providers
          <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-4">
          <CustomProviders {...settings} />
        </div>
      </details>
    </div>
  );
};
