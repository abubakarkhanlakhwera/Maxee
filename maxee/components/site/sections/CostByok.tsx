import { costByok } from "@/lib/site-content";
import { ProductFrame } from "@/components/site/ProductFrame";

// cost-transparency.png confirmed dimensions: 1536 × 1024
const IMG_W = 1536;
const IMG_H = 1024;

function CheckIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      style={{ color: "var(--accent)", flexShrink: 0, marginTop: "2px" }}
    >
      <circle cx="8" cy="8" r="7.5" stroke="var(--accent-bg)" strokeWidth="1" fill="var(--accent-bg)" />
      <path
        d="M5 8.25l2 2 4-4"
        stroke="var(--accent)"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CostByok() {
  return (
    <section
      id="byok"
      className="section-pad"
      style={{ background: "var(--surface-soft)" }}
    >
      {/* Full-bleed surface-soft band with inner container */}
      <div className="site-container">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          {/* ── Text column ──────────────────────────────────────────── */}
          <div className="flex flex-col gap-8">
            {/* Eyebrow */}
            <div className="flex items-center gap-3">
              <span
                className="h-px w-6"
                style={{ background: "var(--accent)" }}
                aria-hidden="true"
              />
              <span className="section-kicker" style={{ letterSpacing: "0.1em" }}>
                BYOK &amp; cost control
              </span>
            </div>

            {/* Heading */}
            <h2
              className="font-display tracking-tight m-0"
              style={{
                fontSize: "clamp(2rem, 4vw, 3rem)",
                lineHeight: 1.1,
                color: "var(--foreground)",
              }}
            >
              {costByok.title}
            </h2>

            {/* Body */}
            <p
              className="text-base leading-relaxed m-0 max-w-lg"
              style={{ color: "var(--text-body)" }}
            >
              {costByok.body}
            </p>

            {/* Checklist */}
            <ul className="flex flex-col gap-4 m-0 p-0 list-none">
              {costByok.points.map((point) => (
                <li key={point} className="flex items-start gap-3">
                  <CheckIcon />
                  <span
                    className="text-sm leading-relaxed"
                    style={{ color: "var(--text-body)" }}
                  >
                    {point}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* ── Visual column ────────────────────────────────────────── */}
          <div className="w-full">
            <ProductFrame
              src="/features/cost-transparency.png"
              alt="Maxee cost dashboard — token usage and estimated spend per meeting and provider"
              width={IMG_W}
              height={IMG_H}
              className="w-full"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

export default CostByok;
