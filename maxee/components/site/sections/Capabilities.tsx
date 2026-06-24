import Image from "next/image";
import { capabilities } from "@/lib/site-content";

// Confirmed dimensions
// realtime-intelligence.png: 1254 × 1254 (square)
// cost-transparency.png:     1536 × 1024 (3:2)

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
          Layout (6 cards):
          - Card 0: has realtime-intelligence.png  → md:col-span-2
          - Cards 1–4: text-only                   → md:col-span-1
          - Card 5: has cost-transparency.png      → md:col-span-2

          On lg (3 cols):
            Row 1: [Card 0 ×2] [Card 1 ×1]
            Row 2: [Card 2 ×1] [Card 3 ×1] [Card 4 ×1]
            Row 3: [Card 5 ×2] empty (or wraps cleanly)

          On md (2 cols):
            Spanning cards fill entire row; text-only cards pair up.
        */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {capabilities.map((cap, i) => {
            const isFeature = Boolean(cap.image);
            return (
              <div
                key={cap.title}
                className={`bento-card flex flex-col${isFeature ? " md:col-span-2" : ""}`}
              >
                {/* Image block — only for cards that have a screenshot */}
                {cap.image && (
                  <div className="rounded-xl overflow-hidden border border-[#232a30] bg-[var(--p-bg)] p-1.5 m-5 mb-0">
                    {/* Fake window chrome dots */}
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5">
                      <span className="h-2 w-2 rounded-full bg-[#2a3239]" aria-hidden="true" />
                      <span className="h-2 w-2 rounded-full bg-[#2a3239]" aria-hidden="true" />
                      <span className="h-2 w-2 rounded-full bg-[#2a3239]" aria-hidden="true" />
                    </div>
                    <Image
                      src={`/${cap.image}`}
                      alt={cap.title}
                      width={i === 0 ? 1254 : 1536}
                      height={i === 0 ? 1254 : 1024}
                      className="w-full rounded-lg"
                    />
                  </div>
                )}

                {/* Text content */}
                <div className={`flex flex-col gap-2 p-6${cap.image ? " pt-5" : ""}`}>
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
