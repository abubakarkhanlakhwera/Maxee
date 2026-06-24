import Link from "next/link";
import { ArrowRight, CheckCircle2, LockKeyhole, MonitorCheck } from "lucide-react";

import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { createPageMetadata } from "@/lib/seo";

export const metadata = createPageMetadata({
  title: "About maxee - Real-Time AI Meeting Assistant for Windows",
  description:
    "Learn why maxee is built as a Windows desktop meeting assistant with BYOK provider control, real-time guidance, and transparent analytics.",
  path: "/about",
  keywords: ["about maxee", "real-time meeting AI", "BYOK AI assistant", "Windows AI app"],
});

const principles = [
  {
    title: "Real-time beats after-the-fact",
    description:
      "Maxee focuses on helping during the meeting, when a concise answer, recap, or follow-up question is still useful.",
    icon: MonitorCheck,
  },
  {
    title: "Users control the model layer",
    description:
      "Bring-your-own-key provider setup keeps model choice, cost, and reliability decisions closer to the user.",
    icon: LockKeyhole,
  },
  {
    title: "Analytics need explicit access",
    description:
      "Cost dashboards and traces are useful operational tools, so Maxee gates them with user-bound entitlements.",
    icon: CheckCircle2,
  },
] as const;

export default function AboutPage() {
  return (
    <main className="site-shell">
      <Navbar />

      <section className="site-container pb-24 pt-28">
        <Link
          href="/"
          className="text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-950"
        >
          Back to home
        </Link>

        <div className="mt-8 max-w-3xl">
          <p className="section-kicker">About maxee</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
            Maxee is built for live meeting help on Windows.
          </h1>
          <p className="mt-5 text-lg leading-8 text-neutral-600">
            Maxee is a Windows desktop application that provides real-time AI
            guidance during meetings, using your own AI provider keys, with built-in
            transcript, cost tracking, and file context features.
          </p>
        </div>

        <section className="mt-12 grid gap-4 md:grid-cols-3">
          {principles.map((principle) => {
            const Icon = principle.icon;

            return (
              <article key={principle.title} className="bento-card p-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-neutral-200 bg-neutral-50 text-neutral-950">
                  <Icon className="h-5 w-5" />
                </span>
                <h2 className="mt-5 text-xl font-semibold text-neutral-950">
                  {principle.title}
                </h2>
                <p className="mt-2 text-sm leading-6 text-neutral-600">
                  {principle.description}
                </p>
              </article>
            );
          })}
        </section>

        <section className="subtle-card mt-12 p-6 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight text-neutral-950">
            Why this product exists
          </h2>
          <div className="mt-5 space-y-4 text-neutral-600">
            <p className="leading-7">
              Most meeting AI tools are optimized for post-call notes. That helps
              with review, but it does not help when a customer, interviewer, or
              teammate asks something difficult in the moment.
            </p>
            <p className="leading-7">
              Maxee takes a different approach: keep a focused desktop companion
              available during the conversation, let users attach the files that
              matter, and keep provider control visible instead of hiding usage
              behind a closed bundle.
            </p>
          </div>
          <Link href="/download" className="primary-button mt-7">
            Download for Windows
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>
      </section>

      <SiteFooter />
    </main>
  );
}
