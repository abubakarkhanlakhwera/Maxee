import type { Metadata } from "next";
import { Fraunces, Inter, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

import FlowTracker from "@/components/FlowTracker";
import { SITE_URL } from "@/lib/seo";

const display = Fraunces({
  variable: "--font-display",
  subsets: ["latin"],
  axes: ["opsz"],
  weight: ["400", "500", "600"],
  display: "swap",
});

const sans = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "maxee - Real-Time AI Meeting Assistant for Windows | BYOK",
    template: "%s | maxee",
  },
  description:
    "maxee is a real-time AI meeting assistant for Windows with live guidance, transcripts, file context, BYOK provider control, traces, and cost visibility.",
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
  authors: [{ name: "maxee", url: SITE_URL }],
  creator: "maxee",
  publisher: "maxee",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: SITE_URL,
    siteName: "maxee",
    title: "maxee - Real-Time AI Meeting Assistant for Windows | BYOK",
    description:
      "Real-time meeting guidance, transcripts, file context, traces, and BYOK provider control for Windows.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "maxee - Real-Time AI Meeting Assistant for Windows",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "maxee - Real-Time AI Meeting Assistant for Windows | BYOK",
    description:
      "Real-time meeting guidance, BYOK provider control, transcripts, traces, and cost visibility for Windows.",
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
      { url: "/maxee-logo-icon-bw-16.png", sizes: "16x16", type: "image/png" },
      { url: "/maxee-logo-icon-bw-32.png", sizes: "32x32", type: "image/png" },
      { url: "/maxee-logo-icon-bw-48.png", sizes: "48x48", type: "image/png" },
    ],
    shortcut: "/maxee-logo-icon-bw-32.png",
    apple: [{ url: "/maxee-logo-icon-bw-180.png", sizes: "180x180", type: "image/png" }],
  },
  verification: {
    google: "googledb2a855de32dcd09",
  },
};

const orgJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "maxee",
  url: SITE_URL,
  logo: `${SITE_URL}/maxee-logo-icon-bw.png`,
};

const siteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "maxee",
  url: SITE_URL,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} ${plexMono.variable} h-full antialiased`}
    >
      <head>
        <link rel="icon" href="/favicon.ico" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(siteJsonLd) }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <FlowTracker />
        {children}
      </body>
    </html>
  );
}
