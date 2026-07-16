import { CheckCircle2, LaptopMinimalCheck, ShieldCheck } from "lucide-react";

import { DownloadButtons } from "@/components/download/DownloadButtons";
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

      {/* ── Hero section ─────────────────────────────────────────────── */}
      <section className="site-container pb-20 pt-28">
        <div className="flex flex-col gap-2">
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
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_340px] lg:items-start">
          {/* ── Main download card ──────────────────────────────────── */}
          <section className="bento-card p-8 sm:p-10">
            <h1
              className="font-display max-w-2xl tracking-tight"
              style={{
                fontSize: "clamp(2rem, 4.5vw, 3.25rem)",
                lineHeight: 1.1,
                color: "var(--foreground)",
              }}
            >
              Download maxee for Windows.
            </h1>
            <p
              className="mt-4 max-w-xl text-lg leading-relaxed"
              style={{ color: "var(--text-body)" }}
            >
              Install the desktop app for real-time meeting guidance, live
              transcripts, BYOK provider control, and cost visibility — all in
              one focused Windows experience.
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

            <div className="mt-6 flex flex-wrap gap-2">
              <span className="mini-pill">Version {displayVersion}</span>
              <span className="mini-pill">{formatBytes(release.file_size_bytes)}</span>
              <span className="mini-pill">Windows 10 or later</span>
            </div>
          </section>

          {/* ── Release checks sidebar ──────────────────────────────── */}
          <aside className="subtle-card p-6">
            <h2
              className="text-base font-semibold"
              style={{ color: "var(--foreground)" }}
            >
              What&rsquo;s included
            </h2>
            <ul className="mt-5 space-y-4">
              {releaseChecks.map((item) => {
                const Icon = item.icon;

                return (
                  <li key={item.label} className="flex items-start gap-3">
                    <Icon
                      className="mt-0.5 h-5 w-5 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <span
                      className="text-sm"
                      style={{ color: "var(--text-body)" }}
                    >
                      {item.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          </aside>
        </div>

        {/* ── Steps ───────────────────────────────────────────────────── */}
        <section className="mt-8 grid gap-4 md:grid-cols-3">
          {(
            [
              ["1", "Install", "Get maxee from the Microsoft Store or install the .msi directly."],
              ["2", "Sign in", "Launch maxee and sign in to your account."],
              ["3", "Connect providers", "Add your preferred AI provider keys and start a session."],
            ] as const
          ).map(([step, title, description]) => (
            <article key={step} className="bento-card p-6">
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold"
                style={{
                  background: "var(--accent-bg)",
                  color: "var(--accent)",
                }}
              >
                {step}
              </span>
              <h2
                className="mt-4 text-base font-semibold"
                style={{ color: "var(--foreground)" }}
              >
                {title}
              </h2>
              <p
                className="mt-2 text-sm leading-6"
                style={{ color: "var(--text-body)" }}
              >
                {description}
              </p>
            </article>
          ))}
        </section>
      </section>

      {/* ── After install section ─────────────────────────────────────── */}
      <section
        className="section-pad"
        style={{ background: "var(--surface-soft)" }}
      >
        <div className="site-container grid gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:items-center">
          <div>
            <span className="section-kicker">After install</span>
            <h2
              className="font-display mt-4 tracking-tight"
              style={{
                fontSize: "clamp(1.75rem, 3.5vw, 2.75rem)",
                lineHeight: 1.15,
                color: "var(--foreground)",
              }}
            >
              Sign in, connect providers, and start from a clean desktop workflow.
            </h2>
            <p
              className="mt-4 text-lg leading-relaxed"
              style={{ color: "var(--text-body)" }}
            >
              The desktop app handles live assistance, transcripts, attached
              context, and optional analytics in one focused interface.
            </p>
          </div>
          <ProductPreview />
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
