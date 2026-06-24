import type { Metadata } from "next";

export const SITE_URL = "https://www.maxee.app";
export const SITE_NAME = "maxee";

type PageMetadataOptions = {
  title: string;
  description: string;
  path?: `/${string}` | "";
  keywords?: string[];
  image?: string;
};

export function absoluteUrl(path: string = "") {
  if (!path || path === "/") {
    return SITE_URL;
  }

  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function createPageMetadata({
  title,
  description,
  path = "",
  keywords = [],
  image = "/og-image.png",
}: PageMetadataOptions): Metadata {
  const url = absoluteUrl(path);

  return {
    title,
    description,
    keywords,
    alternates: {
      canonical: url,
    },
    openGraph: {
      type: "website",
      locale: "en_US",
      siteName: SITE_NAME,
      url,
      title,
      description,
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export function softwareApplicationJsonLd(path = "") {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "maxee",
    url: absoluteUrl(path),
    logo: `${SITE_URL}/maxee-logo-icon-bw.png`,
    description:
      "Maxee is a Windows desktop application that provides real-time AI guidance during meetings, using your own AI provider keys, with transcripts, file context, traces, and cost visibility.",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Windows 10, Windows 11",
    softwareVersion: "0.1.0",
    isAccessibleForFree: true,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: `${SITE_URL}/api/download`,
    },
    author: {
      "@type": "Organization",
      name: "maxee",
      url: SITE_URL,
    },
  };
}

export function faqPageJsonLd(
  items: readonly {
    question: string;
    answer: string;
  }[],
) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function articleJsonLd(article: {
  title: string;
  description: string;
  slug: string;
  publishedAt: string;
  updatedAt: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description,
    datePublished: article.publishedAt,
    dateModified: article.updatedAt,
    author: {
      "@type": "Organization",
      name: "maxee",
      url: SITE_URL,
    },
    publisher: {
      "@type": "Organization",
      name: "maxee",
      logo: {
        "@type": "ImageObject",
        url: `${SITE_URL}/maxee-logo-icon-bw.png`,
      },
    },
    mainEntityOfPage: absoluteUrl(`/blog/${article.slug}`),
  };
}
