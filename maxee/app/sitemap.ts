import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/seo";
import { BLOG_POSTS } from "@/lib/site-content";

const siteUpdatedAt = new Date("2026-05-19");

type SitemapEntry = MetadataRoute.Sitemap[number];

type PublicRoute = {
  path: "" | `/${string}`;
  changeFrequency: NonNullable<SitemapEntry["changeFrequency"]>;
  priority: number;
  lastModified?: Date | string;
};

const publicRoutes: PublicRoute[] = [
  { path: "", changeFrequency: "weekly", priority: 1.0 },
  { path: "/download", changeFrequency: "weekly", priority: 0.9 },
  { path: "/windows", changeFrequency: "monthly", priority: 0.85 },
  { path: "/byok", changeFrequency: "monthly", priority: 0.85 },
  { path: "/about", changeFrequency: "monthly", priority: 0.7 },
  { path: "/blog", changeFrequency: "weekly", priority: 0.75 },
  { path: "/resources", changeFrequency: "monthly", priority: 0.5 },
  { path: "/resources/manifesto", changeFrequency: "monthly", priority: 0.6 },
  { path: "/resources/press", changeFrequency: "monthly", priority: 0.5 },
  { path: "/support", changeFrequency: "monthly", priority: 0.5 },
  { path: "/support/help-center", changeFrequency: "monthly", priority: 0.5 },
  { path: "/support/contact-us", changeFrequency: "monthly", priority: 0.5 },
  { path: "/legal", changeFrequency: "monthly", priority: 0.5 },
  { path: "/legal/privacy-policy", changeFrequency: "monthly", priority: 0.4 },
  { path: "/legal/terms-of-service", changeFrequency: "monthly", priority: 0.4 },
  { path: "/legal/subprocessors", changeFrequency: "monthly", priority: 0.3 },
  { path: "/status", changeFrequency: "daily", priority: 0.5 },
];

function sitemapEntry(route: PublicRoute): SitemapEntry {
  return {
    url: absoluteUrl(route.path),
    lastModified: route.lastModified ? new Date(route.lastModified) : siteUpdatedAt,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  };
}

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...publicRoutes.map(sitemapEntry),
    ...BLOG_POSTS.map((post) =>
      sitemapEntry({
        path: `/blog/${post.slug}`,
        lastModified: post.updatedAt,
        changeFrequency: "monthly",
        priority: 0.65,
      }),
    ),
  ];
}
