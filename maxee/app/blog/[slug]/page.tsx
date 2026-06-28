import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import { articleJsonLd, createPageMetadata } from "@/lib/seo";
import { BLOG_POSTS } from "@/lib/site-content";

export function generateStaticParams() {
  return BLOG_POSTS.map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const post = BLOG_POSTS.find((item) => item.slug === slug);

  if (!post) {
    return {};
  }

  return createPageMetadata({
    title: post.title,
    description: post.description,
    path: `/blog/${post.slug}`,
    keywords: ["AI meeting assistant", "real-time meeting AI", "BYOK meeting AI"],
  });
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const post = BLOG_POSTS.find((item) => item.slug === slug);

  if (!post) {
    notFound();
  }

  return (
    <main className="site-shell">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd(post)) }}
      />
      <Navbar />

      <article className="site-container max-w-3xl pb-24 pt-28">
        <Link
          href="/blog"
          className="text-sm font-semibold text-neutral-500 transition-colors hover:text-neutral-950"
        >
          Back to blog
        </Link>

        <header className="mt-8">
          <div className="flex flex-wrap gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#1d8bd8]">
            <span>{post.category}</span>
            <span aria-hidden="true">/</span>
            <span>{post.readingTime}</span>
          </div>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-neutral-950 sm:text-6xl">
            {post.title}
          </h1>
          <p className="mt-5 text-lg leading-8 text-neutral-600">{post.description}</p>
          <p className="mt-4 text-sm text-neutral-500">
            Published {post.publishedAt}. Last updated {post.updatedAt}.
          </p>
        </header>

        <div className="mt-10 space-y-8 text-neutral-700">
          <p className="text-xl leading-9 text-neutral-800">{post.intro}</p>
          {post.sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-2xl font-semibold tracking-tight text-neutral-950">
                {section.heading}
              </h2>
              <p className="mt-3 leading-8">{section.body}</p>
            </section>
          ))}
        </div>

        <section className="subtle-card mt-12 p-6">
          <h2 className="text-xl font-semibold text-neutral-950">Next step</h2>
          <p className="mt-2 text-sm leading-6 text-neutral-600">
            Try Maxee on Windows and connect the provider keys you already use.
          </p>
          <Link href="/download" className="primary-button mt-5">
            Download for Windows
          </Link>
        </section>
      </article>

      <SiteFooter />
    </main>
  );
}
