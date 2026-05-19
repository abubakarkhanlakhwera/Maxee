import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  LaptopMinimalCheck,
  ShieldCheck,
} from "lucide-react";

import { ProductPreview } from "@/components/site/ProductPreview";
import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { getActiveRelease } from "@/lib/admin-data";
import { createPageMetadata } from "@/lib/seo";

const releaseChecks = [
  { icon: CheckCircle2, label: "Production MSI installer" },
  { icon: LaptopMinimalCheck, label: "Configured for Windows x64" },
  { icon: ShieldCheck, label: "Secure hosted backend connection" },
] as const;

export const metadata = createPageMetadata({
  title: "Download maxee for Windows",
  description:
    "Download maxee for Windows, a real-time AI meeting assistant with live guidance, transcripts, BYOK provider control, and cost visibility.",
  path: "/download",
  keywords: ["download maxee", "AI meeting assistant Windows download", "maxee Windows MSI"],
});

export const dynamic = "force-dynamic";

function formatBytes(value?: number | null): string {
  if (!value) {
    return "Size pending";
  }

  const mb = value / 1_000_000;
  return `${mb.toFixed(mb >= 10 ? 0 : 1)} MB`;
}

export default async function DownloadPage() {
  const release = await getActiveRelease();
  const displayVersion = release.version.replace(/^v/, "");

  return (
    <main className="site-shell">
      <Navbar />

      <section className="site-container pb-20 pt-28">
        <Link
          href="/"
          className="text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-950"
        >
          Back to home
        </Link>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <section className="subtle-card p-6 sm:p-10">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#4aa3f5]">
              Windows release
            </p>
            <h1 className="mt-4 max-w-2xl text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
              Download maxee for your desktop.
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-neutral-600">
              Install the Windows desktop app for real-time meeting guidance,
              notes, BYOK provider control, traces, and cost visibility.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href="/api/download" className="primary-button orange-button">
                <Download className="h-5 w-5" />
                Download for Windows
              </a>
              <Link href="/support/contact-us" className="secondary-button">
                Need help?
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap gap-3 text-sm font-semibold text-neutral-700">
              <span className="mini-pill">Version {displayVersion}</span>
              <span className="mini-pill">{formatBytes(release.file_size_bytes)}</span>
              <span className="mini-pill">{release.file_name}</span>
              <span className="mini-pill">Windows 10 or later</span>
            </div>
          </section>

          <aside className="subtle-card p-6">
            <h2 className="text-lg font-semibold text-neutral-950">Release checks</h2>
            <ul className="mt-5 space-y-4 text-sm text-neutral-600">
              {releaseChecks.map((item) => {
                const Icon = item.icon;

                return (
                <li key={item.label} className="flex items-start gap-3">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
                  <span>{item.label}</span>
                </li>
                );
              })}
            </ul>
          </aside>
        </div>

        <section className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            ["1", "Download", "Use the tracked download button above to get the latest MSI."],
            ["2", "Install", "Open the installer and complete the Windows setup flow."],
            ["3", "Sign in", "Launch maxee, sign in, then add your preferred AI keys."],
          ].map(([step, title, description]) => (
            <article key={step} className="bento-card p-5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-neutral-950 text-sm font-bold text-white">
                {step}
              </span>
              <h2 className="mt-4 text-lg font-semibold text-neutral-950">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-neutral-600">{description}</p>
            </article>
          ))}
        </section>
      </section>

      <section className="section-pad bg-[#f7f8fa]">
        <div className="site-container grid gap-8 lg:grid-cols-[0.78fr_1.22fr] lg:items-center">
          <div>
            <p className="section-kicker">After install</p>
            <h2 className="mt-4 text-4xl font-semibold tracking-[-0.04em] text-black sm:text-5xl">
              Sign in, connect providers, and start from a clean desktop workflow.
            </h2>
            <p className="mt-4 text-lg leading-8 text-[#475467]">
              The desktop app handles live assistance, transcripts, attached context,
              and optional analytics in one focused interface.
            </p>
          </div>
          <ProductPreview />
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
