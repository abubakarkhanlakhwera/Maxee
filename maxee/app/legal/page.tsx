import Link from "next/link";
import Image from "next/image";
import type { Metadata } from "next";

const legalLinks = [
  {
    href: "/legal/privacy-policy",
    title: "Privacy Policy",
    description: "What data Maxee collects, why it is processed, and your control options.",
  },
  {
    href: "/legal/terms-of-service",
    title: "Terms and Conditions",
    description: "Rules, responsibilities, and legal terms for using Maxee.",
  },
  {
    href: "/legal/subprocessors",
    title: "Subprocessors",
    description: "Vendors that may process data to operate core product features.",
  },
] as const;

export default function LegalIndexPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-5xl px-6 pb-20 pt-24 sm:px-10">
      <Link href="/" className="text-sm text-gray-400 transition-colors hover:text-white">
        Back to home
      </Link>

      <div className="mt-6 flex items-center gap-4">
        <span className="brand-logo-shell brand-logo-shell-lg">
          <Image src="/maxee-logo-icon.png" alt="maxee" width={44} height={44} className="brand-logo-img" />
        </span>
        <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">Legal</h1>
      </div>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-gray-300">
        Legal pages for privacy, terms, and vendor processing disclosures.
      </p>

      <section className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {legalLinks.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-2xl border border-white/10 bg-white/3 p-6 transition-colors hover:bg-white/6 flex items-start gap-4"
          >
            <span className="brand-logo-shell brand-logo-shell-sm">
              <Image src="/maxee-logo-icon.png" alt="icon" width={32} height={32} className="brand-logo-img" />
            </span>
            <div>
              <h2 className="text-xl font-semibold text-white">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-gray-300">{item.description}</p>
            </div>
          </Link>
        ))}
      </section>
    </main>
  );
}

export const metadata: Metadata = {
  title: "Legal — Maxee",
  description: "Legal pages for Maxee including Privacy Policy, Terms, and Subprocessors.",
};