import type { Metadata } from "next";
import { IBM_Plex_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";

import FlowTracker from "@/components/FlowTracker";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const siteUrl = "https://www.maxee.app";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),

  title: {
    default: "maxee — Live Meeting Intelligence for Desktop",
    template: "%s | maxee",
  },
  description:
    "maxee gives you real-time strategic guidance during meetings. Bring your own AI keys, track every dollar, and operate with full transparency. Download free for Windows.",
  keywords: [
    "maxee",
    "meeting intelligence",
    "AI meeting assistant",
    "live meeting guidance",
    "desktop AI assistant",
    "real-time meeting AI",
    "BYOK AI assistant",
    "AI cost tracking",
    "meeting overlay",
    "Windows AI app",
  ],
  authors: [{ name: "maxee", url: siteUrl }],
  creator: "maxee",
  publisher: "maxee",

  alternates: {
    canonical: siteUrl,
  },

  openGraph: {
    type: "website",
    locale: "en_US",
    url: siteUrl,
    siteName: "maxee",
    title: "maxee — Live Meeting Intelligence for Desktop",
    description:
      "Real-time strategic guidance during meetings. Bring your own AI keys, track costs, stay in control. Free download for Windows.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "maxee — Live Meeting Intelligence for Desktop",
      },
    ],
  },

  twitter: {
    card: "summary_large_image",
    title: "maxee — Live Meeting Intelligence for Desktop",
    description:
      "Real-time strategic guidance during meetings. BYOK, full cost visibility, privacy-first. Free for Windows.",
    images: ["/og-image.png"],
  },

  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },

  icons: {
    icon: [
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/maxee-logo-icon.svg", sizes: "48x48", type: "image/svg+xml" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico" },
    ],
    shortcut: "/favicon.ico",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },

  verification: {
    google: "googledb2a855de32dcd09",
  },
};

// JSON-LD Structured Data
const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "maxee",
  url: siteUrl,
  logo: `${siteUrl}/maxee-logo-icon.svg`,
  description:
    "Live meeting intelligence for desktop. Real-time strategic guidance, AI cost tracking, and full transparency.",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Windows",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    description: "Free with access code",
  },
  author: {
    "@type": "Organization",
    name: "maxee",
    url: siteUrl,
  },
  aggregateRating: {
    "@type": "AggregateRating",
    ratingValue: "4.8",
    ratingCount: "120",
  },
};

// Additional JSON-LD for Organization and WebSite to improve logo discovery
const orgJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "maxee",
  url: siteUrl,
  logo: `${siteUrl}/maxee-logo-icon.svg`,
};

const siteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "maxee",
  url: siteUrl,
  potentialAction: {
    "@type": "SearchAction",
    target: `${siteUrl}/search?q={search_term_string}`,
    "query-input": "required name=search_term_string",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${plexMono.variable} h-full antialiased`}
    >
      <head>
        <link rel="icon" href="/maxee-logo-icon.png" sizes="48x48" type="image/png" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <FlowTracker />
        {children}
      </body>
    </html>
  );
}

