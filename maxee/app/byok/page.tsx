import Link from "next/link";
import { ArrowRight, BarChart3, KeyRound, LockKeyhole, ServerCog } from "lucide-react";

import { ProductPreview } from "@/components/site/ProductPreview";
import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { createPageMetadata, softwareApplicationJsonLd } from "@/lib/seo";

export const metadata = createPageMetadata({
  title: "BYOK AI Meeting Assistant - maxee",
  description:
    "Maxee supports bring-your-own-key meeting AI workflows so users can choose model providers, control spend, and keep AI configuration transparent.",
  path: "/byok",
  keywords: [
    "BYOK AI meeting assistant",
    "bring your own API key meeting tool",
    "meeting AI with own OpenAI key",
    "AI meeting assistant cost control",
  ],
});

const byokBenefits = [
  {
    title: "Choose your provider",
    description:
      "Use the AI provider accounts you already trust instead of being locked into a single bundled model layer.",
    icon: ServerCog,
  },
  {
    title: "Control costs directly",
    description:
      "BYOK makes model usage easier to reason about because requests, providers, and analytics can stay tied to your own setup.",
    icon: BarChart3,
  },
  {
    title: "Keep access explicit",
    description:
      "Provider keys, hosted analytics, and user-bound entitlements remain visible parts of the workflow.",
    icon: LockKeyhole,
  },
] as const;

export default function ByokPage() {
  return (
    <main className="site-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareApplicationJsonLd("/byok")) }}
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
            <p className="section-kicker">Bring your own key</p>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
              Meeting AI with your own provider keys.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-neutral-600">
              Maxee is built for users who want transparent meeting AI: choose the
              provider, understand usage, and keep the model layer under your control.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/download" className="primary-button">
                Download maxee
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link href="/blog/byok-meeting-ai-cost-control" className="secondary-button">
                Read the BYOK guide
              </Link>
            </div>
          </section>

          <ProductPreview variant="context" />
        </div>

        <section className="mt-12 grid gap-4 md:grid-cols-3">
          {byokBenefits.map((benefit) => {
            const Icon = benefit.icon;

            return (
              <article key={benefit.title} className="bento-card p-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-neutral-200 bg-neutral-50 text-neutral-950">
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
                Useful for founders, developers, and power users.
              </h2>
              <p className="mt-2 text-sm leading-6 text-neutral-600">
                Bring provider keys for your preferred models, then use Maxee for live
                guidance, transcript context, and optional cost visibility.
              </p>
            </div>
            <span className="mini-pill">
              <KeyRound className="h-3.5 w-3.5 text-emerald-600" />
              BYOK-ready
            </span>
          </div>
        </section>
      </section>

      <SiteFooter />
    </main>
  );
}
