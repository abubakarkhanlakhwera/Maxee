import { FileText, MonitorCheck, ShieldCheck } from "lucide-react";

import { DownloadButtons } from "@/components/download/DownloadButtons";
import { ProductPreview } from "@/components/site/ProductPreview";
import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { createPageMetadata, softwareApplicationJsonLd } from "@/lib/seo";

export const metadata = createPageMetadata({
  title: "AI Meeting Assistant for Windows - maxee",
  description:
    "Use maxee as a Windows desktop AI meeting assistant for real-time guidance, transcripts, file context, and provider-controlled meeting workflows.",
  path: "/windows",
  keywords: [
    "AI meeting assistant Windows",
    "Windows meeting AI",
    "real-time meeting assistant Windows",
    "desktop AI meeting assistant",
  ],
});

const windowsBenefits = [
  {
    title: "Runs beside your meeting",
    description:
      "Maxee is built as a Windows companion, so it can support calls, browser meetings, videos, and work sessions without a meeting bot joining the room.",
    icon: MonitorCheck,
  },
  {
    title: "Keeps live context visible",
    description:
      "Use transcripts, answers, notes, and follow-up prompts while the conversation is still happening.",
    icon: FileText,
  },
  {
    title: "Designed around user control",
    description:
      "Connect the AI providers you choose, keep analytics access explicit, and use clear download and support surfaces.",
    icon: ShieldCheck,
  },
] as const;

export default function WindowsPage() {
  return (
    <main className="site-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApplicationJsonLd("/windows")) }}
      />
      <Navbar />

      <section className="site-container pb-24 pt-28">
        {/* ── Eyebrow ────────────────────────────────────────────────────── */}
        <div className="flex items-center gap-3">
          <span
            className="h-px w-6"
            style={{ background: "var(--accent)" }}
            aria-hidden="true"
          />
          <span
            className="text-[11px] font-semibold uppercase tracking-[0.12em]"
            style={{ color: "var(--accent)" }}
          >
            Windows desktop app
          </span>
        </div>

        {/* ── Hero split ─────────────────────────────────────────────────── */}
        <div className="mt-8 grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
          <section>
            <h1
              className="font-display tracking-tight"
              style={{
                fontSize: "clamp(2.25rem, 5vw, 3.75rem)",
                lineHeight: 1.08,
                color: "var(--foreground)",
              }}
            >
              Real-time AI meeting help for Windows.
            </h1>
            <p
              className="mt-5 max-w-xl text-lg leading-relaxed"
              style={{ color: "var(--text-body)" }}
            >
              Maxee gives Windows users live guidance, transcript context,
              attached files, and cost-aware AI workflows during active meetings.
            </p>

            <div className="mt-8">
              <DownloadButtons />
              <p
                className="mt-3 text-sm"
                style={{ color: "var(--text-muted)" }}
              >
                Installs and auto-updates through the Microsoft Store.
              </p>
            </div>
          </section>

          <ProductPreview variant="transcript" />
        </div>

        {/* ── Benefit cards ──────────────────────────────────────────────── */}
        <section className="mt-16 grid gap-4 md:grid-cols-3">
          {windowsBenefits.map((benefit) => {
            const Icon = benefit.icon;

            return (
              <article key={benefit.title} className="bento-card p-6">
                <span
                  className="inline-flex h-10 w-10 items-center justify-center rounded-2xl"
                  style={{
                    background: "var(--accent-bg)",
                    color: "var(--accent)",
                  }}
                >
                  <Icon className="h-5 w-5" />
                </span>
                <h2
                  className="mt-5 text-lg font-semibold"
                  style={{ color: "var(--foreground)" }}
                >
                  {benefit.title}
                </h2>
                <p
                  className="mt-2 text-sm leading-6"
                  style={{ color: "var(--text-body)" }}
                >
                  {benefit.description}
                </p>
              </article>
            );
          })}
        </section>

        {/* ── Compatibility callout ──────────────────────────────────────── */}
        <section className="subtle-card mt-12 p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2
                className="font-display text-2xl tracking-tight"
                style={{ color: "var(--foreground)" }}
              >
                Built for Windows 10 and Windows 11 workflows.
              </h2>
              <p
                className="mt-2 text-sm leading-6"
                style={{ color: "var(--text-body)" }}
              >
                Install through the Microsoft Store or download the .msi
                directly, sign in, and connect the AI provider keys you already
                use.
              </p>
            </div>
            <span className="mini-pill shrink-0">Windows x64</span>
          </div>
        </section>
      </section>

      <SiteFooter />
    </main>
  );
}
