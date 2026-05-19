import Link from "next/link";
import { ArrowRight, CheckCircle2, FileText, MonitorCheck, ShieldCheck } from "lucide-react";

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
        <Link
          href="/"
          className="text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-950"
        >
          Back to home
        </Link>

        <div className="mt-8 grid gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
          <section>
            <p className="section-kicker">Windows desktop app</p>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
              Real-time AI meeting help for Windows.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-neutral-600">
              Maxee gives Windows users live guidance, transcript context, attached
              files, and cost-aware AI workflows during active meetings.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/download" className="primary-button">
                Download for Windows
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/byok" className="secondary-button">
                Explore BYOK
              </Link>
            </div>
          </section>

          <ProductPreview variant="transcript" />
        </div>

        <section className="mt-12 grid gap-4 md:grid-cols-3">
          {windowsBenefits.map((benefit) => {
            const Icon = benefit.icon;

            return (
              <article key={benefit.title} className="bento-card p-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#d7edf9] bg-[#eff8ff] text-[#1d8bd8]">
                  <Icon className="h-5 w-5" />
                </span>
                <h2 className="mt-5 text-xl font-semibold text-neutral-950">
                  {benefit.title}
                </h2>
                <p className="mt-2 text-sm leading-6 text-neutral-600">
                  {benefit.description}
                </p>
              </article>
            );
          })}
        </section>

        <section className="subtle-card mt-12 p-6 sm:p-8">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-2xl font-semibold tracking-tight text-neutral-950">
                Built for Windows 10 and Windows 11 workflows.
              </h2>
              <p className="mt-2 text-sm leading-6 text-neutral-600">
                Download the current MSI, install locally, sign in, and connect the AI
                provider keys you already use.
              </p>
            </div>
            <span className="mini-pill">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              Windows x64
            </span>
          </div>
        </section>
      </section>

      <SiteFooter />
    </main>
  );
}
