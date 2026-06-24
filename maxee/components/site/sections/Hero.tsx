import Link from "next/link";
import { hero } from "@/lib/site-content";
import { ProductFrame } from "@/components/site/ProductFrame";

// hero-mockup.png actual dimensions: 1536 × 1024 (3:2 ratio)
const MOCKUP_W = 1536;
const MOCKUP_H = 1024;

export function Hero() {
  return (
    <section className="site-container pt-28 pb-20 lg:pt-36 lg:pb-24">
      <div className="flex flex-col gap-14 lg:flex-row lg:items-center lg:gap-10">
        {/* ── Text column ────────────────────────────────────────────────── */}
        <div className="flex flex-col gap-8 lg:w-[55%] lg:shrink-0">
          {/* Eyebrow */}
          <div className="flex items-center gap-3">
            <span
              className="h-px w-6"
              style={{ background: "var(--accent)" }}
              aria-hidden="true"
            />
            <span
              className="text-[11px] font-semibold uppercase tracking-[0.12em]"
              style={{ color: "var(--accent)" }}
            >
              {hero.eyebrow}
            </span>
          </div>

          {/* Headline */}
          <h1
            className="font-display tracking-tight"
            style={{
              fontSize: "clamp(2.75rem, 6vw, 4.5rem)",
              lineHeight: 1.05,
              color: "var(--foreground)",
            }}
          >
            {hero.title}
          </h1>

          {/* Subtitle */}
          <p
            className="text-lg leading-relaxed max-w-xl"
            style={{ color: "var(--text-body)" }}
          >
            {hero.subtitle}
          </p>

          {/* CTAs */}
          <div className="flex flex-wrap gap-3">
            <Link href="/download" className="primary-button">
              Download for Windows
            </Link>
            <a href="#how" className="secondary-button">
              See how it works
            </a>
          </div>
        </div>

        {/* ── Product showcase ────────────────────────────────────────────── */}
        {/*
          On desktop the frame bleeds slightly toward the right edge:
          - lg:w-[52%] lets it be larger than its natural share
          - lg:-mr-5 nudges it to the viewport edge for an "oversized" feel
          - overflow-hidden on the parent section is intentionally omitted
            so the bleed is visible; .site-container clips at 1180px.
        */}
        <div className="w-full lg:w-[52%] lg:-mr-5 lg:shrink-0">
          <ProductFrame
            src="/hero-mockup.png"
            alt="Maxee meeting copilot — live in-meeting guidance overlay on Windows"
            width={MOCKUP_W}
            height={MOCKUP_H}
            className="w-full"
          />
        </div>
      </div>
    </section>
  );
}

export default Hero;
