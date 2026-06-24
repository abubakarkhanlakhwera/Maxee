import { Hero } from "@/components/site/sections/Hero";
import { TrustStrip } from "@/components/site/sections/TrustStrip";
import { HowItWorks } from "@/components/site/sections/HowItWorks";
import { Capabilities } from "@/components/site/sections/Capabilities";
import { CostByok } from "@/components/site/sections/CostByok";
import { Privacy } from "@/components/site/sections/Privacy";
import { FaqList } from "@/components/site/FaqList";
import { FinalCta } from "@/components/site/sections/FinalCta";
import { SiteFooter } from "@/components/site/SiteFooter";
import Navbar from "@/components/ui/Navbar";
import ScrollReveal from "@/components/ui/ScrollReveal";
import {
  createPageMetadata,
  faqPageJsonLd,
  softwareApplicationJsonLd,
} from "@/lib/seo";
import { FAQ_ITEMS } from "@/lib/site-content";

export const metadata = createPageMetadata({
  title: "maxee - Real-Time AI Meeting Assistant for Windows | BYOK",
  description:
    "Download maxee, a real-time AI meeting assistant for Windows with live guidance, transcripts, file context, BYOK provider control, traces, and cost visibility.",
  path: "",
  keywords: [
    "real-time AI meeting assistant",
    "AI meeting assistant Windows",
    "BYOK meeting assistant",
    "live meeting AI",
    "AI meeting notes no bot",
    "Windows meeting transcription",
  ],
});

export default function Home() {
  const homeJsonLd = [softwareApplicationJsonLd("/"), faqPageJsonLd(FAQ_ITEMS)];

  return (
    <main className="site-shell">
      {homeJsonLd.map((item) => (
        <script
          key={item["@type"]}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(item) }}
        />
      ))}
      <Navbar />
      <Hero />
      <TrustStrip />
      <ScrollReveal><HowItWorks /></ScrollReveal>
      <ScrollReveal><Capabilities /></ScrollReveal>
      <ScrollReveal><CostByok /></ScrollReveal>
      <ScrollReveal><Privacy /></ScrollReveal>
      <ScrollReveal><FaqList /></ScrollReveal>
      <ScrollReveal><FinalCta /></ScrollReveal>
      <SiteFooter />
    </main>
  );
}
