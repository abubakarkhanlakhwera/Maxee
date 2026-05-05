import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Download,
  KeyRound,
  LockKeyhole,
  MessageSquare,
  Mic2,
  Monitor,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import Navbar from "@/components/ui/Navbar";

const featureRows = [
  {
    title: "Live answers during the call",
    description:
      "Ask for what to say next, follow-up questions, or a structured recap while the meeting is still happening.",
    icon: MessageSquare,
  },
  {
    title: "Bring your own model keys",
    description:
      "Connect OpenAI, Anthropic, Gemini, Groq, Mistral, Perplexity, OpenRouter, and local Ollama providers.",
    icon: KeyRound,
  },
  {
    title: "Cost visibility when unlocked",
    description:
      "Track requests, tokens, latency, traces, and model spend for users with active analytics access.",
    icon: BarChart3,
  },
] as const;

const faqItems = [
  {
    question: "Is maxee free?",
    answer:
      "The project is free and open source under AGPL-3.0-only. Hosted analytics access can be enabled per user with an entitlement code.",
  },
  {
    question: "Does maxee join my meetings?",
    answer:
      "No. maxee is a desktop app that runs locally and helps you from your own screen. You remain responsible for consent and lawful use.",
  },
  {
    question: "Where do support requests go?",
    answer:
      "Public support requests are submitted from the website and managed from the admin support inbox.",
  },
] as const;

const controlItems = [
  { icon: Zap, label: "Fast response controls" },
  { icon: Activity, label: "Trace and request observability" },
  { icon: Monitor, label: "Windows-first desktop experience" },
] as const;

const trustItems = [
  {
    icon: ShieldCheck,
    title: "Responsible usage",
    description: "Built around consent, lawful use, and clear user control.",
  },
  {
    icon: KeyRound,
    title: "Local keys",
    description: "Users configure their own model providers inside the app.",
  },
  {
    icon: BarChart3,
    title: "Analytics gate",
    description: "Cost and trace visibility stays user-bound and server enforced.",
  },
  {
    icon: Sparkles,
    title: "Open source",
    description: "AGPL-licensed code for open-source derivative projects.",
  },
] as const;

function ProductMockup() {
  return (
    <div className="product-window">
      <div className="product-titlebar" />
      <div className="grid min-h-[520px] grid-cols-[184px_1fr] bg-white max-lg:grid-cols-1">
        <aside className="border-r border-[#eef0f3] p-5 max-lg:hidden">
          <div className="flex items-center gap-3">
            <span className="brand-logo-shell brand-logo-shell-sm">
              <Image
                src="/maxee-logo-icon-bw.png"
                alt=""
                width={32}
                height={32}
                className="brand-logo-img"
              />
            </span>
            <div>
              <p className="text-sm font-bold text-black">maxee</p>
              <p className="text-[11px] text-[#6b7280]">v0.1.0</p>
            </div>
          </div>
          <div className="mt-8 grid gap-1.5 text-sm text-[#4b5563]">
            {["Dashboard", "Chats", "Modes", "Responses", "Traces", "API Keys"].map(
              (item, index) => (
                <div
                  key={item}
                  className={`rounded-xl px-3 py-2 ${
                    index === 0
                      ? "border border-[#cfe8ff] bg-[#eff8ff] font-semibold text-[#4aa3f5]"
                      : ""
                  }`}
                >
                  {item}
                </div>
              ),
            )}
          </div>
        </aside>
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#eef0f3] pb-5">
            <div className="flex items-center gap-3">
              <span className="brand-logo-shell brand-logo-shell-sm">
                <Image
                  src="/maxee-logo-icon-bw.png"
                  alt=""
                  width={32}
                  height={32}
                  className="brand-logo-img"
                />
              </span>
              <div>
                <h3 className="text-lg font-bold text-black">Good evening</h3>
                <p className="text-sm text-[#6b7280]">Meeting Intelligence - maxee</p>
              </div>
            </div>
            <span className="primary-button orange-button">
              <Mic2 className="h-4 w-4" />
              Resume Session
            </span>
          </div>

          <div className="mt-7 rounded-2xl border border-[#fed7aa] bg-[#fff7ed] p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="flex items-center gap-2 text-sm font-bold text-black">
                  <LockKeyhole className="h-4 w-4 text-[#f97316]" />
                  Analytics access required
                </p>
                <p className="mt-1 text-sm text-[#6b7280]">
                  Redeem a user-bound code to unlock cost dashboards and traces.
                </p>
              </div>
              <span className="secondary-button min-h-9 px-4 text-xs">Open Settings</span>
            </div>
          </div>

          <div className="mt-7 rounded-2xl border border-[#e7e7ea] p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-black">Session History</h3>
              <span className="mini-pill">Today</span>
            </div>
            <div className="mt-6 grid gap-3">
              {[
                ["clarifying agent's calculation process", "2m 56s", "6 messages"],
                ["Reviewing questions 11 to 13 now", "4s", "Paused"],
                ["Analyzing a Screenshot", "8s", "14 messages"],
              ].map(([title, time, meta], index) => (
                <div
                  key={title}
                  className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 ${
                    index === 1
                      ? "border-[#fed7aa] bg-[#fff7ed]"
                      : "border-[#eceef2] bg-[#fafafa]"
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-black">{title}</p>
                    <p className="mt-1 text-xs text-[#737373]">{meta}</p>
                  </div>
                  <p className="text-sm font-bold text-black">{time}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <main className="site-shell">
      <Navbar />

      <section className="site-container flex min-h-[100dvh] flex-col justify-center pt-28">
        <div className="grid items-center gap-12 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <h1 className="max-w-3xl text-5xl font-bold leading-[1.02] tracking-[-0.045em] text-black sm:text-6xl lg:text-7xl">
              Live meeting intelligence for Windows.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-8 text-[#4b5563]">
              maxee helps you think clearly during calls with real-time answers, notes,
              provider control, and transparent cost analytics.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="/api/download" className="primary-button">
                <Download className="h-4 w-4" />
                Download for Windows
              </a>
              <a href="#product" className="secondary-button">
                See how it works
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
            <div className="mt-8 flex flex-wrap gap-2">
              {["BYOK", "Windows desktop", "Cost traces", "User-bound analytics"].map((item) => (
                <span key={item} className="mini-pill">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-green)]" />
                  {item}
                </span>
              ))}
            </div>
          </div>
          <ProductMockup />
        </div>
      </section>

      <section id="product" className="section-pad">
        <div className="site-container">
          <div className="max-w-2xl">
            <h2 className="text-4xl font-bold tracking-[-0.035em] text-black sm:text-5xl">
              Helpful while the conversation is still live.
            </h2>
            <p className="mt-4 text-lg leading-8 text-[#5f6673]">
              maxee is built around the workflows already in the desktop app: sessions,
              modes, responses, traces, shortcuts, and provider keys.
            </p>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {featureRows.map((feature) => (
              <article key={feature.title} className="bento-card p-6">
                <feature.icon className="h-7 w-7 text-[#111827]" />
                <h3 className="mt-6 text-xl font-bold text-black">{feature.title}</h3>
                <p className="mt-3 text-sm leading-6 text-[#5f6673]">{feature.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="workflow" className="section-pad bg-[#f7f8fa]">
        <div className="site-container">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1fr]">
            <div>
              <h2 className="text-4xl font-bold tracking-[-0.035em] text-black sm:text-5xl">
                Set up once. Use it in every meeting.
              </h2>
              <p className="mt-4 text-lg leading-8 text-[#5f6673]">
                Download the desktop app, sign in, connect providers, and tune maxee for
                interviews, sales calls, study sessions, or general work.
              </p>
              <a href="/api/download" className="primary-button mt-8">
                <Download className="h-4 w-4" />
                Get the desktop app
              </a>
            </div>
            <div className="grid gap-4">
              {[
                ["01", "Connect your providers", "Use your own AI API keys and keep provider spend under your control."],
                ["02", "Start or resume a session", "Capture context and ask for help without leaving your current workflow."],
                ["03", "Review notes and traces", "Unlocked analytics show cost, latency, model usage, and session-level details."],
              ].map(([step, title, description]) => (
                <div key={step} className="subtle-card flex gap-5 p-5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black text-sm font-bold text-white">
                    {step}
                  </span>
                  <div>
                    <h3 className="font-bold text-black">{title}</h3>
                    <p className="mt-1 text-sm leading-6 text-[#5f6673]">{description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="notes" className="section-pad">
        <div className="site-container">
          <div className="grid gap-8 lg:grid-cols-[1fr_0.9fr] lg:items-center">
            <div className="product-window">
              <div className="product-titlebar" />
              <div className="p-6">
                <div className="flex items-center gap-3">
                  <Bot className="h-5 w-5" />
                  <h3 className="text-lg font-bold text-black">Instant meeting notes</h3>
                </div>
                <div className="mt-5 grid gap-3">
                  {[
                    "Clarified pricing objection and next steps",
                    "Captured follow-up questions for technical review",
                    "Generated concise recap for the team",
                  ].map((item) => (
                    <div key={item} className="rounded-xl border border-[#e7e7ea] bg-[#fafafa] p-4">
                      <p className="text-sm font-semibold text-black">{item}</p>
                      <p className="mt-1 text-xs text-[#737373]">
                        Action item, owner, and context preserved.
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div>
              <h2 className="text-4xl font-bold tracking-[-0.035em] text-black sm:text-5xl">
                Notes, responses, and traces in one desktop flow.
              </h2>
              <p className="mt-4 text-lg leading-8 text-[#5f6673]">
                maxee is not just a website wrapper. It is a desktop control surface for
                model selection, shortcuts, response preferences, and post-call review.
              </p>
              <div className="mt-7 grid gap-3">
                {controlItems.map((item) => {
                  const Icon = item.icon;

                  return (
                  <div key={item.label} className="flex items-center gap-3 text-sm font-semibold text-black">
                    <Icon className="h-5 w-5 text-[#4aa3f5]" />
                    {item.label}
                  </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="trust" className="section-pad bg-[#f7f8fa]">
        <div className="site-container">
          <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <h2 className="text-4xl font-bold tracking-[-0.035em] text-black sm:text-5xl">
                Transparent by design.
              </h2>
              <p className="mt-4 text-lg leading-8 text-[#5f6673]">
                Use maxee responsibly, keep provider credentials under your control, and
                contact support directly when launch or account issues appear.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/legal/privacy-policy" className="secondary-button">Privacy</Link>
                <Link href="/support/contact-us" className="secondary-button">Support</Link>
                <Link href="/status" className="secondary-button">Status</Link>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {trustItems.map((item) => {
                const Icon = item.icon;

                return (
                <article key={item.title} className="bento-card p-5">
                  <Icon className="h-6 w-6 text-black" />
                  <h3 className="mt-4 font-bold text-black">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-[#5f6673]">{item.description}</p>
                </article>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="section-pad">
        <div className="site-container">
          <div className="rounded-[28px] bg-black px-6 py-12 text-center text-white sm:px-12">
            <h2 className="mx-auto max-w-2xl text-4xl font-bold tracking-[-0.035em] sm:text-5xl">
              Meeting intelligence that helps during the call, not after.
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-lg leading-8 text-[#d1d5db]">
              Download maxee for Windows and connect your own AI providers.
            </p>
            <a href="/api/download" className="primary-button mt-8 border-white bg-white text-black hover:bg-[#f3f4f6]">
              <Download className="h-4 w-4" />
              Download for Windows
            </a>
          </div>
        </div>
      </section>

      <section className="section-pad border-t border-[#e7e7ea]">
        <div className="site-container">
          <h2 className="text-3xl font-bold tracking-[-0.025em] text-black">Questions</h2>
          <div className="mt-6 divide-y divide-[#e7e7ea] rounded-2xl border border-[#e7e7ea] bg-white">
            {faqItems.map((item) => (
              <div key={item.question} className="p-6">
                <h3 className="font-bold text-black">{item.question}</h3>
                <p className="mt-2 text-sm leading-6 text-[#5f6673]">{item.answer}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-[#e7e7ea] bg-white py-10">
        <div className="site-container flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <span className="brand-logo-shell brand-logo-shell-sm">
                <Image src="/maxee-logo-icon-bw.png" alt="maxee" width={32} height={32} className="brand-logo-img" />
              </span>
              <span className="font-bold text-black">maxee</span>
            </div>
            <p className="mt-3 max-w-sm text-sm leading-6 text-[#5f6673]">
              Live meeting intelligence for Windows. Built for transparent, user-controlled AI workflows.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 text-sm sm:grid-cols-3">
            <div className="grid gap-2">
              <p className="font-bold text-black">Product</p>
              <a href="/api/download" className="text-[#5f6673] hover:text-black">Download</a>
              <Link href="/status" className="text-[#5f6673] hover:text-black">Status</Link>
            </div>
            <div className="grid gap-2">
              <p className="font-bold text-black">Support</p>
              <Link href="/support/contact-us" className="text-[#5f6673] hover:text-black">Contact</Link>
              <Link href="/resources/press" className="text-[#5f6673] hover:text-black">Press</Link>
            </div>
            <div className="grid gap-2">
              <p className="font-bold text-black">Legal</p>
              <Link href="/legal/privacy-policy" className="text-[#5f6673] hover:text-black">Privacy</Link>
              <Link href="/legal/terms-of-service" className="text-[#5f6673] hover:text-black">Terms</Link>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
