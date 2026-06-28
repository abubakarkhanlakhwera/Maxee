import { CheckCircle2, FileText, Mic2, Search, Sparkles } from "lucide-react";

type ProductPreviewProps = {
  variant?: "chat" | "transcript" | "context";
};

const transcriptLines = [
  ["Alex", "Let's start with a quick update on the onboarding flow."],
  ["Priya", "We completed the first iteration. Users will see fewer steps."],
  ["Jordan", "Great. What about performance on the dashboard?"],
  ["Priya", "We improved load time by 40% on the latest build."],
] as const;

const contextFiles = [
  ["Product Roadmap.pdf", "PDF - 2.4 MB"],
  ["Q2 Planning.docx", "DOCX - 1.1 MB"],
  ["Metrics Overview.xlsx", "XLSX - 980 KB"],
] as const;

export function ProductPreview({ variant = "chat" }: ProductPreviewProps) {
  return (
    <div className="desktop-preview">
      <div className="desktop-preview-bar">
        <span className="font-semibold">maxee</span>
        <span className="font-mono text-[11px] text-[#667085]">00:12:48</span>
      </div>

      <div className="desktop-preview-body">
        <aside className="desktop-preview-sidebar">
          {["Chat", "Threads", "Transcript", "Context", "Settings"].map((item) => (
            <div
              key={item}
              className={item === variantLabel(variant) ? "is-active" : undefined}
            >
              {item}
            </div>
          ))}
        </aside>

        {variant === "chat" ? <ChatPreview /> : null}
        {variant === "transcript" ? <TranscriptPreview /> : null}
        {variant === "context" ? <ContextPreview /> : null}
      </div>
    </div>
  );
}

function variantLabel(variant: NonNullable<ProductPreviewProps["variant"]>) {
  if (variant === "transcript") {
    return "Transcript";
  }

  if (variant === "context") {
    return "Context";
  }

  return "Chat";
}

function ChatPreview() {
  return (
    <div className="desktop-preview-panel">
      <div className="desktop-preview-bubble desktop-preview-bubble-user">
        What were the key takeaways from the product sync?
      </div>
      <div className="desktop-preview-bubble desktop-preview-bubble-ai">
        <span className="desktop-preview-ai-dot">
          <Sparkles className="h-3.5 w-3.5" />
        </span>
        <div>
          <p>Here are the key takeaways from the product sync:</p>
          <ul>
            <li>We are launching the new onboarding flow next week.</li>
            <li>The team will focus on performance and reliability.</li>
            <li>Customer feedback will drive the next priorities.</li>
          </ul>
        </div>
      </div>
      <div className="desktop-preview-input">Ask about your meeting...</div>
      <div className="desktop-preview-status">
        <span className="inline-flex items-center gap-1.5 text-emerald-700">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Listening
        </span>
        <span>Automatic</span>
        <span className="inline-flex items-center gap-1.5">
          Smart mode
          <span className="h-4 w-7 rounded-full bg-black p-0.5">
            <span className="block h-3 w-3 translate-x-3 rounded-full bg-white" />
          </span>
        </span>
      </div>
    </div>
  );
}

function TranscriptPreview() {
  return (
    <div className="desktop-preview-panel">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-semibold">Product Sync</p>
        <div className="inline-flex items-center gap-2 rounded-full border border-[#e5e7eb] px-3 py-1 text-xs text-[#667085]">
          <Search className="h-3.5 w-3.5" />
          Search transcript
        </div>
      </div>
      <div className="desktop-preview-transcript">
        {transcriptLines.map(([speaker, message]) => (
          <div key={`${speaker}-${message}`} className="desktop-preview-transcript-row">
            <span>{speaker}</span>
            <p>{message}</p>
          </div>
        ))}
      </div>
      <div className="desktop-preview-status">
        <span className="inline-flex items-center gap-1.5 text-emerald-700">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Listening
        </span>
        <span>Automatic</span>
        <span>Speaker detection on</span>
      </div>
    </div>
  );
}

function ContextPreview() {
  return (
    <div className="desktop-preview-panel">
      <div>
        <p className="text-sm font-semibold">Context</p>
        <p className="mt-1 text-xs text-[#667085]">
          Add files, links, or notes to give maxee more context.
        </p>
      </div>
      <div className="desktop-preview-files">
        {contextFiles.map(([name, meta]) => (
          <div key={name}>
            <span className="desktop-preview-file-icon">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <p>{name}</p>
              <span>{meta}</span>
            </div>
          </div>
        ))}
      </div>
      <div className="desktop-preview-note">
        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
        maxee will use this context to answer questions.
      </div>
      <div className="desktop-preview-status">
        <span className="inline-flex items-center gap-1.5 text-emerald-700">
          <Mic2 className="h-3.5 w-3.5" />
          Listening
        </span>
        <span>Context attached</span>
        <span>Smart mode on</span>
      </div>
    </div>
  );
}
