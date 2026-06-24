// ---------------------------------------------------------------------------
// Typed landing-page content for the maxee editorial redesign (Phase 2).
// All section components should import from here — no inline copy in JSX.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Interfaces
// ---------------------------------------------------------------------------

export interface HeroContent {
  eyebrow: string;
  title: string;
  subtitle: string;
}

export interface TrustPoint {
  label: string;
  /** Filename relative to /public/badges/, optional */
  icon?: string;
}

export interface HowItWorksStep {
  step: number;
  title: string;
  description: string;
}

export interface Capability {
  title: string;
  description: string;
  /** Path relative to /public/, e.g. "features/realtime-intelligence.png" */
  image?: string;
}

export interface CostByokContent {
  title: string;
  body: string;
  points: string[];
}

export interface PrivacyContent {
  title: string;
  body: string;
  points: string[];
}

export interface FaqItem {
  question: string;
  answer: string;
}

export interface FinalCtaContent {
  title: string;
  subtitle: string;
}

// ---------------------------------------------------------------------------
// Hero
// ---------------------------------------------------------------------------

export const hero: HeroContent = {
  eyebrow: "Real-time meeting copilot",
  title: "Think faster in every meeting.",
  subtitle:
    "Maxee listens, synthesizes, and surfaces what matters in real time — so you stay present with complete context. Bring your own key. Track every dollar.",
};

// ---------------------------------------------------------------------------
// Trust points (shown as pill badges under the hero CTA)
// ---------------------------------------------------------------------------

export const trustPoints: TrustPoint[] = [
  { label: "Bring your own key" },
  { label: "Open source (AGPL)" },
  { label: "Tracks every dollar" },
  { label: "Local-first & private" },
];

// ---------------------------------------------------------------------------
// How it works (3-step overview)
// ---------------------------------------------------------------------------

export const howItWorks: HowItWorksStep[] = [
  {
    step: 1,
    title: "Listens",
    description:
      "Maxee captures what's being said in your meeting without a bot joining the call — it works directly on your Windows desktop alongside any meeting app.",
  },
  {
    step: 2,
    title: "Synthesizes",
    description:
      "It reads the live transcript, any files you've attached, and your question, then sends a focused prompt to the AI provider of your choice.",
  },
  {
    step: 3,
    title: "Surfaces",
    description:
      "Concise, spoken-ready guidance appears in a lightweight overlay so you can stay in the conversation rather than context-switching to another tab.",
  },
];

// ---------------------------------------------------------------------------
// Capabilities (feature bento / detail cards)
// Images mapped to confirmed files in public/features/
// ---------------------------------------------------------------------------

export const capabilities: Capability[] = [
  {
    title: "Live in-meeting guidance",
    description:
      "Ask what to say next, request a quick summary, or generate a follow-up question while the conversation is still happening. Answers are short and spoken-ready by design.",
    image: "features/realtime-intelligence.png",
  },
  {
    title: "Live transcripts",
    description:
      "The current spoken segment stays visible and easy to reference. Older context is preserved in the background so the assistant always has what it needs.",
  },
  {
    title: "File and context awareness",
    description:
      "Attach PDFs, Word docs, Excel sheets, slides, or notes before or during a meeting. Maxee grounds its answers in the materials the discussion actually depends on.",
  },
  {
    title: "BYOK provider control",
    description:
      "Connect OpenAI, Anthropic, Gemini, Groq, Mistral, Perplexity, OpenRouter, or a local provider using your own API key. Switch providers per session.",
  },
  {
    title: "AI traces",
    description:
      "Every request, model choice, latency, and token count is recorded for entitled users. Useful for debugging, auditing, and understanding exactly what the assistant did.",
  },
  {
    title: "Cost visibility",
    description:
      "See token usage and estimated spend per meeting and per provider. No black-box billing — you see what each request costs as it happens.",
    image: "features/cost-transparency.png",
  },
];

// ---------------------------------------------------------------------------
// BYOK + cost-tracking differentiator section
// ---------------------------------------------------------------------------

export const costByok: CostByokContent = {
  title: "Your keys. Your costs. Full visibility.",
  body:
    "Maxee does not bundle a proprietary AI model or hide usage behind an opaque subscription. You connect the provider you already trust, and every token spent is attributed and visible.",
  points: [
    "Works with OpenAI, Anthropic, Gemini, Groq, Mistral, Perplexity, OpenRouter, and local providers",
    "Token usage and dollar cost tracked per meeting and per model",
    "No vendor lock-in — switch or add providers without reconfiguring",
    "Cost and trace dashboard gated by entitlement; no data leaves without your opt-in",
  ],
};

// ---------------------------------------------------------------------------
// Privacy / open-source section
// ---------------------------------------------------------------------------

export const privacy: PrivacyContent = {
  title: "Local-first. Open source. User-controlled.",
  body:
    "Maxee is released under AGPL-3.0-only, which means the source is auditable, forkable, and free. The desktop app runs on your machine and sends data only to the AI provider and analytics service you choose.",
  points: [
    "Source code available under AGPL-3.0-only on GitHub",
    "Meeting audio and transcripts stay on your machine by default",
    "Hosted analytics access is opt-in and user-bound",
    "Provider keys are stored locally, never transmitted to maxee servers",
  ],
};

// ---------------------------------------------------------------------------
// FAQ
// Reconciled from the pre-existing FAQ_ITEMS (kept backward-compat below).
// Extended with BYOK, provider, cost-tracking, and OS questions.
// ---------------------------------------------------------------------------

export const faq: FaqItem[] = [
  {
    question: "Which meeting apps does maxee work with?",
    answer:
      "Maxee works as a Windows desktop companion, so it works alongside any meeting app already running on your screen — Zoom, Teams, Google Meet, Webex, or a browser-based call — without joining as a bot.",
  },
  {
    question: "Does maxee only run on Windows?",
    answer:
      "Yes. The current release is a native Windows desktop application. macOS and Linux support are planned but not yet available.",
  },
  {
    question: "What is BYOK and why does it matter?",
    answer:
      "BYOK means bring your own API key. Instead of routing your meetings through a closed service, you connect the AI provider you already use — OpenAI, Anthropic, Gemini, Groq, Mistral, and others — and pay them directly. You keep full control over which model handles your data.",
  },
  {
    question: "Which AI providers are supported?",
    answer:
      "Maxee supports OpenAI, Anthropic, Google Gemini, Groq, Mistral, Perplexity, OpenRouter, and compatible local providers. You can configure multiple providers and choose between them per session.",
  },
  {
    question: "Is maxee free? What does the open-source license mean?",
    answer:
      "Maxee is free and open source under AGPL-3.0-only. You can download, run, and inspect the full source code at no cost. Hosted analytics access — cost dashboards and AI traces — can be unlocked per user with an entitlement code for teams that need spend visibility.",
  },
  {
    question: "How does cost tracking work?",
    answer:
      "When analytics access is enabled, maxee records the token count, model, latency, and estimated dollar cost for every AI request made during a session. You can review this per meeting or across sessions to understand and control your AI spend.",
  },
  {
    question: "Is my meeting data stored or shared?",
    answer:
      "Meeting audio and transcripts are processed on your device. Data is sent only to the AI provider you configure and, if opted in, to the hosted analytics service. Your provider API keys are stored locally and never transmitted to maxee servers.",
  },
  {
    question: "Can I attach files for meeting context?",
    answer:
      "Yes. Maxee supports context from PDF, Word, Excel, PowerPoint, plain-text notes, and links. Attaching the relevant document lets the assistant answer with the materials the meeting actually depends on rather than generic responses.",
  },
];

// ---------------------------------------------------------------------------
// Final CTA (closing section)
// ---------------------------------------------------------------------------

export const finalCta: FinalCtaContent = {
  title: "Ready to stay present in every meeting?",
  subtitle:
    "Download maxee for Windows — free, open source, and ready to work with the AI provider you already use.",
};

// ---------------------------------------------------------------------------
// Backward-compat: pre-existing exports (Phase 1 consumers still import these)
// ---------------------------------------------------------------------------

/** @deprecated Import `faq` instead — same data, proper TypeScript type. */
export const FAQ_ITEMS = faq as ReadonlyArray<FaqItem>;

export const BLOG_POSTS = [
  {
    slug: "ai-help-during-a-meeting",
    title: "How to Get AI Help During a Meeting, Not Just After",
    description:
      "A practical guide to using real-time AI meeting assistance on Windows while keeping human judgment and meeting context in the loop.",
    publishedAt: "2026-05-19",
    updatedAt: "2026-05-19",
    category: "Guide",
    readingTime: "6 min read",
    intro:
      "Post-meeting notes are useful, but they arrive after the moment has passed. Real-time meeting AI is different: it helps you understand, respond, and follow up while the conversation is still active.",
    sections: [
      {
        heading: "Start with the live question",
        body:
          "The fastest workflow is to capture the current spoken question or topic, then ask the assistant for a concise answer you can say next. This keeps the output focused on the actual meeting rather than a generic summary.",
      },
      {
        heading: "Keep only the latest transcript visible",
        body:
          "A live assistant should show the current spoken segment clearly while retaining older context in the background. That separation reduces clutter and helps you trust what the model is responding to right now.",
      },
      {
        heading: "Attach the documents that matter",
        body:
          "Meeting answers improve when the assistant has the relevant PDF, spreadsheet, slide deck, policy, or notes. File context turns a generic model response into advice grounded in the materials being discussed.",
      },
      {
        heading: "Use real-time guidance carefully",
        body:
          "AI should support the user, not replace judgment. The best meeting workflow keeps answers short, visible, and easy to accept, revise, or ignore depending on the conversation.",
      },
    ],
  },
  {
    slug: "byok-meeting-ai-cost-control",
    title: "Why BYOK Meeting AI Gives Users Better Cost Control",
    description:
      "Bring-your-own-key meeting tools let users choose their model provider, manage spend, and avoid opaque subscription usage limits.",
    publishedAt: "2026-05-19",
    updatedAt: "2026-05-19",
    category: "BYOK",
    readingTime: "5 min read",
    intro:
      "BYOK means bring your own key. Instead of hiding model usage behind a fixed subscription, a BYOK meeting app lets users connect the AI provider they already trust and monitor what each request costs.",
    sections: [
      {
        heading: "Provider choice matters",
        body:
          "Different meetings need different models. Some users prefer OpenAI for general reasoning, Groq for fast transcription workflows, Gemini for multimodal tasks, or local providers for controlled environments.",
      },
      {
        heading: "Transparent usage reduces surprises",
        body:
          "A meeting assistant should make token usage, latency, request counts, and model costs visible when analytics access is enabled. That gives individuals and teams a practical way to control spend.",
      },
      {
        heading: "BYOK fits technical users",
        body:
          "Developers, founders, students, and power users often already have AI provider accounts. BYOK lets them use those accounts instead of paying for another closed bundle.",
      },
      {
        heading: "Entitlements keep analytics controlled",
        body:
          "Cost dashboards and traces can be valuable, but they also need access control. User-bound entitlements keep analytics visible only to the users who should have that feature.",
      },
    ],
  },
] as const;

export type BlogPost = (typeof BLOG_POSTS)[number];
