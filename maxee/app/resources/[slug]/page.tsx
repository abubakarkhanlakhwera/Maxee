import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { createPageMetadata } from "@/lib/seo";

const RESOURCE_PAGES = {
  manifesto: {
    title: "maxee Manifesto",
    description:
      "maxee is built for practical meeting intelligence: useful guidance, transparent controls, and user-owned AI setup.",
    points: [
      "Users control model providers, prompts, and cost visibility.",
      "Guidance must improve workflow without pretending to replace judgment.",
      "Launch surfaces must be clear, readable, accessible, and legally safe.",
    ],
  },
  press: {
    title: "Press",
    description:
      "Press resources for journalists, creators, and partners covering maxee.",
    points: [
      "Product one-pager and approved brand assets are available on request.",
      "Interview requests are handled through Support > Contact Us.",
      "For urgent media requests, include publication name and deadline.",
    ],
  },
} as const;

type ResourceSlug = keyof typeof RESOURCE_PAGES;

export function generateStaticParams() {
  return Object.keys(RESOURCE_PAGES).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = RESOURCE_PAGES[slug as ResourceSlug];

  if (!page) {
    return {};
  }

  return createPageMetadata({
    title: `${page.title} - maxee`,
    description: page.description,
    path: `/resources/${slug}`,
  });
}

export default async function ResourcePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = RESOURCE_PAGES[slug as ResourceSlug];

  if (!page) {
    notFound();
  }

  return (
    <main className="site-shell">
      <Navbar />

      <section className="site-container max-w-4xl pb-24 pt-28">
        <Link
          href="/"
          className="text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-950"
        >
          Back to home
        </Link>
        <h1 className="mt-8 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
          {page.title}
        </h1>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-neutral-600">{page.description}</p>

        <section className="subtle-card mt-10 p-6 sm:p-8">
          <h2 className="text-lg font-semibold text-neutral-950">Details</h2>
          <ul className="mt-4 space-y-3 text-neutral-600">
            {page.points.map((point) => (
              <li key={point} className="flex gap-3">
                <span
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-neutral-950"
                  aria-hidden="true"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </section>
      </section>

      <SiteFooter />
    </main>
  );
}
