export const FAQ_ITEMS = [
  {
    question: "Which meeting apps does maxee work with?",
    answer:
      "Maxee works as a Windows desktop companion, so it can help with meetings, browser calls, videos, and work sessions already running on your screen instead of requiring a meeting bot.",
  },
  {
    question: "Is meeting data stored or shared?",
    answer:
      "Maxee is designed around user control: you choose the AI providers, hosted analytics are user-bound, and sensitive desktop workflows stay tied to the account and settings you configure.",
  },
  {
    question: "Can I upload files for context?",
    answer:
      "Yes. Maxee supports context from PDF, Word, Excel, PowerPoint, notes, and links so the assistant can answer with the documents your meeting depends on.",
  },
  {
    question: "Is maxee free?",
    answer:
      "Maxee is free and open source under AGPL-3.0-only. Hosted analytics access can be enabled per user with an entitlement code when cost and trace visibility are needed.",
  },
  {
    question: "What makes maxee different from post-meeting note tools?",
    answer:
      "Maxee focuses on real-time help during the meeting. It can listen, use current context, and produce spoken-ready guidance while the conversation is still happening.",
  },
] as const;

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
