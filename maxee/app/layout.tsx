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

export const metadata: Metadata = {
  title: "maxee | Download Desktop AI Assistant",
  description:
    "Download maxee and pick a monthly feature plan. Bring your own AI API key and keep full visibility into every session cost.",
  keywords: [
    "maxee",
    "desktop ai assistant",
    "meeting assistant",
    "ai cost tracking",
    "download app",
    "pricing plans",
  ],
  icons: {
    icon: "/maxee-logo-icon.png",
    shortcut: "/maxee-logo-icon.png",
    apple: "/maxee-logo-icon.png",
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
      <body className="min-h-full flex flex-col">
        <FlowTracker />
        {children}
      </body>
    </html>
  );
}
