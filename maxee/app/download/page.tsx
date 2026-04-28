import type { Metadata } from "next";
import Link from "next/link";
import { Download, ShieldCheck, LaptopMinimalCheck, CheckCircle2 } from "lucide-react";

const RELEASE_VERSION = "0.1.0";
const RELEASE_SIZE = "9.12 MB";

export const metadata: Metadata = {
  title: "Download maxee for Windows",
  description: "Download the latest maxee desktop installer for Windows.",
};

export default async function DownloadPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const resolvedSearchParams = searchParams ? await searchParams : {};
  const promoRequired =
    resolvedSearchParams.promo === "required" ? "Promo access is required before download." : null;

  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 pb-24 pt-24 sm:px-10">
      <Link href="/" className="text-sm text-gray-400 transition-colors hover:text-white">
        Back to home
      </Link>

      <section className="mt-8 rounded-4xl border border-white/10 bg-white/3 p-8 sm:p-10">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#8fc6f2]">Release</p>
        <h1 className="mt-4 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
          maxee desktop is now available to download.
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-relaxed text-gray-300">
          Install the production Windows build for your device.
        </p>

        {promoRequired ? (
          <div className="mt-6 rounded-2xl border border-amber-300/20 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {promoRequired}
          </div>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <a
            href="/api/download"
            className="inline-flex items-center gap-2 rounded-full border border-[#8fc6f2]/35 bg-linear-to-r from-[#223a52] to-[#2d4c6a] px-7 py-3 text-base font-semibold text-white transition-all duration-300 hover:scale-[1.02] hover:shadow-[0_0_36px_rgba(143,198,242,0.28)]"
          >
            <Download className="h-5 w-5" />
            Download for Windows
          </a>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-4 text-sm text-zinc-300">
          <div className="rounded-full border border-white/12 bg-black/25 px-4 py-2">
            Version {RELEASE_VERSION} • {RELEASE_SIZE}
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-3 text-sm text-zinc-300 sm:grid-cols-3">
          <div className="bento-card rounded-xl px-4 py-3">Installer: MSI package</div>
          <div className="bento-card rounded-xl px-4 py-3">Architecture: x64</div>
          <div className="bento-card rounded-xl px-4 py-3">Platform: Windows 10 or later</div>
        </div>
      </section>

      <section className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
        <article className="bento-card rounded-2xl p-6 sm:p-7">
          <h2 className="text-xl font-semibold tracking-tight text-white">Install in 3 steps</h2>
          <ol className="mt-4 space-y-3 text-gray-300">
            <li className="flex gap-3">
              <span className="text-[#8fc6f2]">1.</span>
              <span>Download the Windows installer.</span>
            </li>
            <li className="flex gap-3">
              <span className="text-[#8fc6f2]">2.</span>
              <span>Open the .msi file and complete setup.</span>
            </li>
            <li className="flex gap-3">
              <span className="text-[#8fc6f2]">3.</span>
              <span>Launch maxee and sign in with Google or email.</span>
            </li>
          </ol>
        </article>

        <article className="bento-card rounded-2xl p-6 sm:p-7">
          <h2 className="text-xl font-semibold tracking-tight text-white">Release checks</h2>
          <ul className="mt-4 space-y-3 text-gray-300">
            <li className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-4 w-4 text-emerald-300" />
              <span>Production MSI build generated successfully.</span>
            </li>
            <li className="flex items-start gap-3">
              <LaptopMinimalCheck className="mt-0.5 h-4 w-4 text-emerald-300" />
              <span>Desktop app backend configured to your Vercel API URL.</span>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 text-emerald-300" />
              <span>TLS-secured backend endpoint is reachable.</span>
            </li>
          </ul>
        </article>
      </section>

      <section className="mt-8 rounded-2xl border border-white/10 bg-white/2 p-6 sm:p-7">
        <h2 className="text-xl font-semibold tracking-tight text-white">Need help?</h2>
        <p className="mt-3 max-w-2xl text-gray-300">
          If a download is blocked by corporate policy, contact your administrator or reach out to
          support with your operating system version and security tooling details.
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/support/contact-us" className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/6 hover:text-white">
            Contact support
          </Link>
          <Link href="/status" className="rounded-full border border-white/15 px-4 py-2 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/6 hover:text-white">
            Check system status
          </Link>
        </div>
      </section>
    </main>
  );
}
