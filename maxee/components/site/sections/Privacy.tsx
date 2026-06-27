import Image from "next/image";
import { privacy } from "@/lib/site-content";

// Badge mapping: match point keywords to badge filenames in /public/badges/
interface BadgeEntry {
  file: string;
  alt: string;
}

const BADGE_MAP: Record<string, BadgeEntry> = {
  "AGPL":       { file: "encrypted.png",    alt: "Open source encrypted badge" },
  "audio":      { file: "encrypted.png",    alt: "Local audio encryption badge" },
  "analytics":  { file: "cost-visible.png", alt: "Cost visible analytics badge" },
  "keys":       { file: "byok.png",         alt: "Bring your own key badge" },
};

// SOC2 badge for the section trust strip at top
const TRUST_BADGES: Array<{ file: string; alt: string }> = [
  { file: "encrypted.png",    alt: "End-to-end encrypted" },
  { file: "byok.png",         alt: "Bring your own key" },
  { file: "soc2.png",         alt: "SOC 2 compliant" },
  { file: "cost-visible.png", alt: "Cost visible" },
];

function resolveBadge(point: string): BadgeEntry | null {
  for (const [keyword, entry] of Object.entries(BADGE_MAP)) {
    if (point.includes(keyword)) return entry;
  }
  return null;
}

function AccentDot() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      style={{ flexShrink: 0, marginTop: "2px" }}
    >
      <circle cx="8" cy="8" r="3.5" fill="var(--accent)" />
    </svg>
  );
}

export function Privacy() {
  return (
    <section
      id="privacy"
      className="section-pad"
      style={{ background: "var(--background)" }}
    >
      <div className="site-container">
        {/* ── Eyebrow ───────────────────────────────────────────── */}
        <div className="flex items-center gap-3" style={{ marginBottom: "24px" }}>
          <span
            className="h-px w-6"
            style={{ background: "var(--accent)" }}
            aria-hidden="true"
          />
          <span className="section-kicker" style={{ letterSpacing: "0.1em" }}>
            Privacy &amp; trust
          </span>
        </div>

        {/* ── Heading ───────────────────────────────────────────── */}
        <h2
          className="font-display tracking-tight m-0"
          style={{
            fontSize: "clamp(2rem, 4vw, 3rem)",
            lineHeight: 1.1,
            color: "var(--foreground)",
            maxWidth: "680px",
            marginBottom: "24px",
          }}
        >
          {privacy.title}
        </h2>

        {/* ── Body ──────────────────────────────────────────────── */}
        <p
          className="text-base leading-relaxed m-0"
          style={{
            color: "var(--text-body)",
            maxWidth: "640px",
            marginBottom: "56px",
          }}
        >
          {privacy.body}
        </p>

        {/* ── Trust badge strip ─────────────────────────────────── */}
        <div
          className="flex flex-wrap gap-4"
          style={{ marginBottom: "56px" }}
          aria-label="Trust certifications"
        >
          {TRUST_BADGES.map((badge) => (
            <div
              key={badge.file}
              className="flex items-center gap-2 subtle-card"
              style={{
                padding: "8px 14px",
                borderRadius: "999px",
              }}
            >
              <Image
                src={`/badges/${badge.file}`}
                alt={badge.alt}
                width={24}
                height={24}
                style={{ objectFit: "contain" }}
              />
            </div>
          ))}
        </div>

        {/* ── Points grid ───────────────────────────────────────── */}
        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-6"
          style={{ maxWidth: "800px" }}
        >
          {privacy.points.map((point) => {
            const badge = resolveBadge(point);
            return (
              <div key={point} className="flex items-start gap-4">
                {badge ? (
                  <div
                    className="flex items-center justify-center"
                    style={{
                      width: "28px",
                      height: "28px",
                      flexShrink: 0,
                      marginTop: "1px",
                    }}
                  >
                    <Image
                      src={`/badges/${badge.file}`}
                      alt={badge.alt}
                      width={24}
                      height={24}
                      style={{ objectFit: "contain" }}
                    />
                  </div>
                ) : (
                  <div
                    style={{
                      width: "28px",
                      height: "28px",
                      flexShrink: 0,
                      marginTop: "1px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <AccentDot />
                  </div>
                )}
                <span
                  className="text-sm leading-relaxed"
                  style={{ color: "var(--text-body)" }}
                >
                  {point}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default Privacy;
