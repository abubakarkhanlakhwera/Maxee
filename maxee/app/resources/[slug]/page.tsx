import Link from "next/link";
import { notFound } from "next/navigation";

const RESOURCE_PAGES = {
  manifesto: {
    title: "Maxee Manifesto",
    description:
      "We believe AI assistants should be transparent, user-controlled, and practical in high-stakes conversations.",
    points: [
      "User ownership of models, prompts, and cost visibility.",
      "Assistive design that improves outcomes without hijacking workflow.",
      "No dark patterns, no hidden pricing, no lock-in assumptions.",
    ],
  },
  press: {
    title: "Press",
    description:
      "Press resources for journalists, creators, and partners covering Maxee.",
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
    <main className="mx-auto min-h-screen w-full max-w-4xl px-6 pb-20 pt-24 sm:px-10">
      <Link href="/" className="text-sm text-gray-400 transition-colors hover:text-white">
        Back to home
      </Link>
      <h1 className="mt-6 text-4xl font-semibold tracking-tight text-white sm:text-5xl">
        {page.title}
      </h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-gray-300">{page.description}</p>

      <section className="mt-10 rounded-2xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
        <h2 className="text-lg font-semibold text-white">Details</h2>
        <ul className="mt-4 space-y-3 text-gray-300">
          {page.points.map((point) => (
            <li key={point} className="flex gap-3">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-400" aria-hidden="true" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
