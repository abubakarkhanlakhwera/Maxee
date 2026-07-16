import Link from "next/link";
import Image from "next/image";
import { ArrowRight, FileText, Newspaper } from "lucide-react";

import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { createPageMetadata } from "@/lib/seo";

const resourceLinks = [
  {
    href: "/resources/manifesto",
    title: "Manifesto",
    description: "Product principles behind maxee's meeting intelligence direction.",
    icon: FileText,
  },
  {
    href: "/resources/press",
    title: "Press",
    description: "Approved positioning and media contact guidance.",
    icon: Newspaper,
  },
] as const;

export default function ResourcesIndexPage() {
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
            Resources
          </h1>
        </div>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-neutral-600">
          Reference pages for launch messaging, product principles, and media requests.
        </p>

        <section className="mt-10 grid gap-4 sm:grid-cols-2">
          {resourceLinks.map((item) => {
            const Icon = item.icon;

            return (
              <Link key={item.href} href={item.href} className="bento-card p-6">
                <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-neutral-200 bg-neutral-50 text-neutral-950">
                  <Icon className="h-5 w-5" />
                </span>
                <h2 className="mt-5 text-xl font-semibold text-neutral-950">{item.title}</h2>
                <p className="mt-2 text-sm leading-6 text-neutral-600">{item.description}</p>
                <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-neutral-950">
                  Read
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
  title: "Resources - maxee",
  description: "Resources from maxee: press, manifesto, docs, and downloads.",
  path: "/resources",
});
