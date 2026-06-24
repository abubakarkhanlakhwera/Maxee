import Link from "next/link";
import { finalCta } from "@/lib/site-content";

export function FinalCta() {
  return (
    <section
      id="get-started"
      className="section-pad"
      style={{ background: "var(--background)" }}
    >
      <div className="site-container">
        <div
          className="flex flex-col items-center text-center rounded-3xl"
          style={{
            background: "var(--accent-bg)",
            padding: "clamp(40px, 6vw, 80px) clamp(24px, 6vw, 80px)",
          }}
        >
          {/* ── Eyebrow ─────────────────────────────────────────── */}
          <div className="flex items-center gap-3" style={{ marginBottom: "28px" }}>
            <span
              className="h-px w-6"
              style={{ background: "var(--accent)" }}
              aria-hidden="true"
            />
            <span className="section-kicker" style={{ letterSpacing: "0.1em" }}>
              Get started
            </span>
            <span
              className="h-px w-6"
              style={{ background: "var(--accent)" }}
              aria-hidden="true"
            />
          </div>

          {/* ── Heading ─────────────────────────────────────────── */}
          <h2
            className="font-display tracking-tight m-0"
            style={{
              fontSize: "clamp(2rem, 4.5vw, 3.25rem)",
              lineHeight: 1.1,
              color: "var(--foreground)",
              maxWidth: "680px",
              marginBottom: "20px",
            }}
          >
            {finalCta.title}
          </h2>

          {/* ── Subtitle ────────────────────────────────────────── */}
          <p
            className="text-base leading-relaxed m-0"
            style={{
              color: "var(--text-body)",
              maxWidth: "520px",
              marginBottom: "40px",
            }}
          >
            {finalCta.subtitle}
          </p>

          {/* ── CTA button ──────────────────────────────────────── */}
          <Link href="/download" className="primary-button">
            Download for Windows
          </Link>
        </div>
      </div>
    </section>
  );
}

export default FinalCta;
