import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  KeyRound,
  MessageSquare,
  ShieldCheck,
} from "lucide-react";

import { FaqList } from "@/components/site/FaqList";
import { ProductPreview } from "@/components/site/ProductPreview";
import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import {
  createPageMetadata,
  faqPageJsonLd,
  softwareApplicationJsonLd,
} from "@/lib/seo";
import { FAQ_ITEMS } from "@/lib/site-content";

export const metadata = createPageMetadata({
  title: "maxee - Real-Time AI Meeting Assistant for Windows | BYOK",
  description:
    "Download maxee, a real-time AI meeting assistant for Windows with live guidance, transcripts, file context, BYOK provider control, traces, and cost visibility.",
  path: "",
  keywords: [
    "real-time AI meeting assistant",
    "AI meeting assistant Windows",
    "BYOK meeting assistant",
    "live meeting AI",
    "AI meeting notes no bot",
    "Windows meeting transcription",
  ],
});

const proofPoints = [
  "Windows desktop app",
  "Bring your own AI keys",
  "Live transcript support",
  "User-bound analytics",
] as const;

const workflowSteps = [
  {
    title: "Listen",
    description: "Capture the conversation already happening in your meeting flow.",
  },
  {
    title: "Ask",
    description: "Request answers, follow-ups, recaps, or next-step guidance in context.",
  },
  {
    title: "Review",
    description: "Return to transcripts, sessions, traces, and useful meeting context later.",
  },
] as const;

const featureRows = [
  {
    title: "Real-time guidance",
    description:
      "Ask what to say next, summarize the discussion, or generate follow-up questions while the meeting is still live.",
    icon: MessageSquare,
  },
  {
    title: "Context-aware answers",
    description:
      "Attach PDFs, docs, sheets, presentations, and notes so maxee can answer with the right meeting context.",
    icon: FileText,
  },
  {
    title: "Provider control",
    description:
      "Use your own OpenAI, Anthropic, Gemini, Groq, Mistral, Perplexity, OpenRouter, or local provider keys.",
    icon: KeyRound,
  },
  {
    title: "Cost and traces",
    description:
      "Unlock request, token, latency, and model-spend visibility for entitled users only.",
    icon: BarChart3,
  },
] as const;

export default function Home() {
  const homeJsonLd = [softwareApplicationJsonLd("/"), faqPageJsonLd(FAQ_ITEMS)];

  return (
    <main className="site-shell">
      {homeJsonLd.map((item) => (
        <script
          key={item["@type"]}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(item) }}
        />
      ))}
      <Navbar />

      <section className="site-container flex min-h-[100dvh] flex-col justify-center pt-28">
        <div className="max-w-4xl">
          <p className="section-kicker">Live meeting intelligence</p>
          <h1 className="mt-4 max-w-4xl text-5xl font-semibold leading-[0.98] tracking-[-0.055em] text-black sm:text-6xl lg:text-7xl">
            Get help during the meeting, not after it.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-[#475467]">
            maxee is a Windows desktop companion for live answers, transcripts,
            meeting context, and cost visibility across the AI providers you choose.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href="/api/download" className="primary-button">
              <Download className="h-4 w-4" />
              Download for Windows
            </a>
            <Link href="/download" className="secondary-button">
              View release details
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap gap-2">
            {proofPoints.map((item) => (
              <span key={item} className="mini-pill">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                {item}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-12 pb-12">
          <ProductPreview />
        </div>
      </section>

      <section id="features" className="section-pad">
        <div className="site-container">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="section-kicker">What it does</p>
              <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] text-black sm:text-5xl">
                One desktop workflow for live help and post-call clarity.
              </h2>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {featureRows.map((feature) => {
                const Icon = feature.icon;

                return (
                  <article key={feature.title} className="bento-card p-5">
                    <Icon className="h-5 w-5 text-black" />
                    <h3 className="mt-5 text-lg font-semibold text-black">
                      {feature.title}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-[#667085]">
                      {feature.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="section-pad bg-[#f7f8fa]">
        <div className="site-container grid gap-8 lg:grid-cols-2 lg:items-center">
          <ProductPreview variant="transcript" />
          <div>
            <p className="section-kicker">Stay in flow</p>
            <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] text-black sm:text-5xl">
              Follow the live conversation without losing the thread.
            </h2>
            <p className="mt-4 max-w-xl text-lg leading-8 text-[#475467]">
              Keep the latest transcript visible, preserve useful context in the
              background, and move naturally from listening to response generation.
            </p>
          </div>
        </div>
      </section>

      <section id="workflow" className="section-pad">
        <div className="site-container">
          <div className="grid gap-8 lg:grid-cols-[0.75fr_1.25fr]">
            <div>
              <p className="section-kicker">Workflow</p>
              <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] text-black sm:text-5xl">
                Simple enough to use mid-call.
              </h2>
              <p className="mt-4 text-lg leading-8 text-[#475467]">
                maxee is designed around the few actions that matter in a meeting,
                so the interface stays useful when your attention is elsewhere.
              </p>
            </div>
            <div className="grid gap-4">
              {workflowSteps.map((step, index) => (
                <div key={step.title} className="subtle-card flex gap-5 p-5">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black text-sm font-semibold text-white">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <h3 className="font-semibold text-black">{step.title}</h3>
                    <p className="mt-1 text-sm leading-6 text-[#667085]">
                      {step.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="section-pad bg-[#f7f8fa]">
        <div className="site-container grid gap-8 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="section-kicker">Bring context</p>
            <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] text-black sm:text-5xl">
              Add the files the meeting actually depends on.
            </h2>
            <p className="mt-4 max-w-xl text-lg leading-8 text-[#475467]">
              Attach PDFs, Word docs, Excel sheets, slides, and notes so answers stay
              grounded in the work at hand rather than generic guesses.
            </p>
          </div>
          <ProductPreview variant="context" />
        </div>
      </section>

      <section className="section-pad">
        <div className="site-container">
          <div className="grid gap-8 rounded-[28px] border border-[#e4e7ec] bg-black p-6 text-white sm:p-8 lg:grid-cols-[1fr_auto] lg:items-center">
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h2 className="mt-5 max-w-2xl text-3xl font-semibold tracking-[-0.03em] sm:text-4xl">
                User-controlled by design.
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-white/70">
                Bring your own provider keys, keep analytics access gated by entitlement,
                and use a clear support and legal surface when you need help.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <Link href="/legal/privacy-policy" className="secondary-button">
                Privacy policy
              </Link>
              <Link href="/support/contact-us" className="secondary-button">
                Contact support
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="section-pad border-t border-[#e4e7ec]">
        <div className="site-container grid gap-8 lg:grid-cols-[0.7fr_1.3fr]">
          <div>
            <p className="section-kicker">FAQ</p>
            <h2 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-black sm:text-4xl">
              Common questions.
            </h2>
            <p className="mt-4 text-sm leading-6 text-[#667085]">
              These answers are written in full for users and search engines, so
              Maxee can be understood as a Windows real-time AI meeting assistant.
            </p>
          </div>
          <FaqList />
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
