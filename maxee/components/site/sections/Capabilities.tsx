import Image from "next/image";
import { capabilities } from "@/lib/site-content";

// Confirmed dimensions
// realtime-intelligence.png: 1254 × 1254 (square)
// cost-transparency.png:     1536 × 1024 (3:2) — suppressed here; shown in Cost/BYOK section

// "Cost visibility" card is intentionally rendered text-only: its screenshot
// (cost-transparency.png) already appears prominently in the Cost/BYOK section
// that follows, so we suppress it here to avoid showing the same image twice.
const SUPPRESS_IMAGE = new Set(["Cost visibility"]);

export function Capabilities() {
  return (
    <section id="capabilities" className="section-pad">
      <div className="site-container">
        {/* ── Section header ──────────────────────────────────────────── */}
        <div className="flex flex-col gap-4 mb-14">
          <div className="flex items-center gap-3">
            <span
              className="h-px w-6"
              style={{ background: "var(--accent)" }}
              aria-hidden="true"
            />
            <span className="section-kicker" style={{ letterSpacing: "0.1em" }}>
              Capabilities
            </span>
          </div>
          <h2
            className="font-display tracking-tight m-0"
            style={{
              fontSize: "clamp(2rem, 4vw, 3rem)",
              lineHeight: 1.1,
              color: "var(--foreground)",
            }}
          >
            Everything you need, right when the meeting needs it.
          </h2>
          <p
            className="text-base leading-relaxed m-0 max-w-2xl"
            style={{ color: "var(--text-body)" }}
          >
            From live guidance to cost visibility, every feature is built to keep
            you present — not buried in another tab.
          </p>
        </div>

        {/* ── Bento grid ─────────────────────────────────────────────── */}
        {/*
          Layout (6 cards after cost image suppression):
          - Card 0 "Live in-meeting guidance": image → md:col-span-2
          - Cards 1–5: text-only               → md:col-span-1

          On lg (3 cols):
            Row 1: [Card 0 ×2] [Card 1 ×1]
            Row 2: [Card 2 ×1] [Card 3 ×1] [Card 4 ×1]
            Row 3: [Card 5 ×1] (fills cleanly)

          On md (2 cols):
            Card 0 fills entire row; remaining cards pair up.
        */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {capabilities.map((cap) => {
            const showImage = Boolean(cap.image) && !SUPPRESS_IMAGE.has(cap.title);
            return (
              <div
                key={cap.title}
                className={`bento-card flex flex-col${showImage ? " md:col-span-2" : ""}`}
              >
                {/* Image block — only for cards whose image is not suppressed */}
                {showImage && (
                  <div className="rounded-xl overflow-hidden border border-[#232a30] bg-[var(--p-bg)] p-1.5 m-5 mb-0">
                    {/* Fake window chrome dots */}
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#2a3239]" aria-hidden="true" />
                      <span className="h-2 w-2 rounded-full bg-[#2a3239]" aria-hidden="true" />
                      <span className="h-2 w-2 rounded-full bg-[#2a3239]" aria-hidden="true" />
                    </div>
                    {/* Fixed aspect ratio prevents square images from towering over text cards */}
                    <div className="relative aspect-[16/10] overflow-hidden rounded-lg">
                      <Image
                        src={`/${cap.image}`}
                        alt={cap.title}
                        fill
                        className="object-cover object-top"
                        sizes="(max-width: 768px) 100vw, 66vw"
                      />
                    </div>
                  </div>
                )}

                {/* Text content */}
                <div className={`flex flex-col gap-2 p-6${showImage ? " pt-5" : ""}`}>
                  <h3
                    className="text-base font-semibold m-0"
                    style={{ color: "var(--foreground)" }}
                  >
                    {cap.title}
                  </h3>
                  <p
                    className="text-sm leading-relaxed m-0"
                    style={{ color: "var(--text-body)" }}
                  >
                    {cap.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default Capabilities;
