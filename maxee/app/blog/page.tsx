import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";

import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { createPageMetadata } from "@/lib/seo";
import { BLOG_POSTS } from "@/lib/site-content";

export const metadata = createPageMetadata({
  title: "maxee Blog - Real-Time AI Meeting Assistant Guides",
  description:
    "Guides about real-time AI meeting assistance, BYOK provider control, Windows workflows, transcripts, context, and cost visibility.",
  path: "/blog",
  keywords: [
    "AI meeting assistant blog",
    "real-time AI meeting guide",
    "BYOK meeting AI",
    "Windows meeting AI",
  ],
});

export default function BlogIndexPage() {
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

        <div className="mt-8 max-w-3xl">
          <p className="section-kicker">Guides</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
            Practical notes on real-time meeting AI.
          </h1>
          <p className="mt-5 text-lg leading-8 text-neutral-600">
            Learn how to use Maxee for live meeting assistance, BYOK provider
            control, file context, transcripts, and cost-aware AI workflows.
          </p>
        </div>

        <section className="mt-12 grid gap-4 md:grid-cols-2">
          {BLOG_POSTS.map((post) => (
            <Link key={post.slug} href={`/blog/${post.slug}`} className="bento-card p-6">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[#d7edf9] bg-[#eff8ff] text-[#1d8bd8]">
                <BookOpen className="h-5 w-5" />
              </span>
              <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-neutral-500">
                <span>{post.category}</span>
                <span aria-hidden="true">/</span>
                <span>{post.readingTime}</span>
                <span aria-hidden="true">/</span>
                <span>Updated {post.updatedAt}</span>
              </div>
              <h2 className="mt-3 text-2xl font-semibold tracking-tight text-neutral-950">
                {post.title}
              </h2>
              <p className="mt-3 text-sm leading-6 text-neutral-600">{post.description}</p>
              <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-neutral-950">
                Read guide
                <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
          ))}
        </section>
      </section>

      <SiteFooter />
    </main>
  );
}
