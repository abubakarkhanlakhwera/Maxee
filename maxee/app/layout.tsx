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
    default: "maxee - Live Meeting Intelligence for Windows",
    template: "%s | maxee",
  },
  description:
    "maxee gives you real-time meeting guidance, notes, traces, and cost visibility on Windows. Bring your own AI keys and stay in control.",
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
    title: "maxee - Live Meeting Intelligence for Windows",
    description:
      "Real-time meeting guidance, notes, traces, and cost visibility. Bring your own AI keys and download for Windows.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "maxee - Live Meeting Intelligence for Windows",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "maxee - Live Meeting Intelligence for Windows",
    description:
      "Real-time meeting guidance, BYOK provider control, notes, traces, and cost visibility for Windows.",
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

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "maxee",
  url: siteUrl,
  logo: `${siteUrl}/maxee-logo-icon-bw.png`,
  description:
    "Live meeting intelligence for Windows. Real-time guidance, notes, traces, AI cost tracking, and provider control.",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Windows",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    description: "Free Windows desktop download",
  },
  author: {
    "@type": "Organization",
    name: "maxee",
    url: siteUrl,
  },
};

const orgJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "maxee",
  url: siteUrl,
  logo: `${siteUrl}/maxee-logo-icon-bw.png`,
};

const siteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "maxee",
  url: siteUrl,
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
        <link rel="icon" href="/favicon.ico" />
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
      <body className="flex min-h-full flex-col">
        <FlowTracker />
        {children}
      </body>
    </html>
  );
}
