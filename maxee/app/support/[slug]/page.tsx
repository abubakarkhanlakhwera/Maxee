import Link from "next/link";
import { notFound } from "next/navigation";

const SUPPORT_PAGES = {
  "help-center": {
    title: "Help Center",
    description:
      "Find setup guides, troubleshooting steps, and best practices for running Maxee efficiently.",
    points: [
      "Installation and first-run setup for desktop environments.",
      "Model provider configuration and API key troubleshooting.",
      "Sync, capture, and privacy settings explained clearly.",
    ],
  },
  "contact-us": {
    title: "Contact Us",
    description:
      "Need help or have partnership questions? Reach out and include context so we can assist quickly.",
    points: [
      "General support: support@maxee.ai",
      "Security reports: security@maxee.ai",
      "Business and partnerships: hello@maxee.ai",
    ],
  },
} as const;

type SupportSlug = keyof typeof SUPPORT_PAGES;

export function generateStaticParams() {
  return Object.keys(SUPPORT_PAGES).map((slug) => ({ slug }));
}

export default async function SupportPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = SUPPORT_PAGES[slug as SupportSlug];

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
        <h2 className="text-lg font-semibold text-white">Quick Access</h2>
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
