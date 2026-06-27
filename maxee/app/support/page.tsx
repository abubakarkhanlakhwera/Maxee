import Link from "next/link";
import { ArrowRight, BookOpen, LifeBuoy } from "lucide-react";

import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { createPageMetadata } from "@/lib/seo";

const supportLinks = [
  {
    href: "/support/help-center",
    title: "Help Center",
    description: "Setup guides, troubleshooting, and practical usage notes.",
    icon: BookOpen,
  },
  {
    href: "/support/contact-us",
    title: "Contact Us",
    description: "Send a support request for installs, auth, downloads, or Store testing.",
    icon: LifeBuoy,
  },
] as const;

export const metadata = createPageMetadata({
  title: "Support - maxee",
  description:
    "Get help with maxee setup, Google sign-in, entitlement codes, downloads, Microsoft Store testing, and release issues.",
  path: "/support",
});

export default function SupportIndexPage() {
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

        <h1 className="mt-8 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
          Support
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-neutral-600">
          Get help with maxee setup, Google sign-in, entitlement codes, downloads,
          Microsoft Store testing, and release issues.
        </p>

        <section className="mt-10 grid gap-4 sm:grid-cols-2">
          {supportLinks.map((item) => {
            const Icon = item.icon;

            return (
              <Link key={item.href} href={item.href} className="bento-card p-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#d7edf9] bg-[#eff8ff] text-[#1d8bd8]">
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
