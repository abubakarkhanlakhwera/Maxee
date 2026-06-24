import Link from "next/link";
import Image from "next/image";
import { ArrowRight, FileCheck2, LockKeyhole, Users } from "lucide-react";

import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { createPageMetadata } from "@/lib/seo";

const legalLinks = [
  {
    href: "/legal/privacy-policy",
    title: "Privacy Policy",
    description: "What data maxee collects, why it is processed, and your control options.",
    icon: LockKeyhole,
  },
  {
    href: "/legal/terms-of-service",
    title: "Terms and Conditions",
    description: "Rules, responsibilities, and legal terms for using maxee.",
    icon: FileCheck2,
  },
  {
    href: "/legal/subprocessors",
    title: "Subprocessors",
    description: "Vendors that may process data to operate core product features.",
    icon: Users,
  },
] as const;

export default function LegalIndexPage() {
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

        <div className="mt-8 flex items-center gap-4">
          <span className="brand-logo-shell brand-logo-shell-lg">
            <Image
              src="/maxee-logo-icon-bw.png"
              alt="maxee"
              width={44}
              height={44}
              className="brand-logo-img"
            />
          </span>
          <h1 className="text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
            Legal
          </h1>
        </div>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-neutral-600">
          Privacy, terms, and vendor processing disclosures for maxee.
        </p>

        <section className="mt-10 grid gap-4 md:grid-cols-3">
          {legalLinks.map((item) => {
            const Icon = item.icon;

            return (
              <Link key={item.href} href={item.href} className="bento-card p-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-neutral-200 bg-neutral-50 text-neutral-950">
                  <Icon className="h-5 w-5" />
                </span>
                <h2 className="mt-5 text-xl font-semibold text-neutral-950">{item.title}</h2>
                <p className="mt-2 text-sm leading-6 text-neutral-600">{item.description}</p>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-neutral-950">
                  Open
                  <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            );
          })}
        </section>
      </section>

      <SiteFooter />
    </main>
  );
}

export const metadata = createPageMetadata({
  title: "Legal - maxee",
  description: "Legal pages for maxee including Privacy Policy, Terms, and Subprocessors.",
  path: "/legal",
});
