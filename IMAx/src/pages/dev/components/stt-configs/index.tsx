import { Header } from "@/components";
import { UseSettingsReturn } from "@/types";
import { SttProviders } from "./SttProviders";

export const STTProviders = (settings: UseSettingsReturn) => {
  return (
    <div id="stt-providers" className="space-y-3">
      <Header
        title="Speech-to-Text Providers"
        description="Select your preferred STT provider for voice transcription."
        isMainTitle
      />

      <SttProviders {...settings} />
    </div>
  );
};
