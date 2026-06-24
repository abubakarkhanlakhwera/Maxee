import { howItWorks } from "@/lib/site-content";

export function HowItWorks() {
  return (
    <section id="how" className="section-pad">
      <div className="site-container">
        {/* Section header */}
        <div className="flex flex-col gap-4 mb-14">
          <span
            className="section-kicker"
            style={{ letterSpacing: "0.1em" }}
          >
            How it works
          </span>
          <h2
            className="font-display tracking-tight m-0"
            style={{
              fontSize: "clamp(2rem, 4vw, 3rem)",
              lineHeight: 1.1,
              color: "var(--foreground)",
            }}
          >
            From conversation to clarity
            <br />
            in seconds.
          </h2>
        </div>

        {/* Step grid */}
        <div className="grid gap-6 md:grid-cols-3">
          {howItWorks.map((item) => (
            <div key={item.step} className="bento-card p-6 flex flex-col gap-4">
              {/* Step number */}
              <span
                className="font-display leading-none select-none"
                style={{
                  fontSize: "3rem",
                  color: "var(--accent-soft)",
                  opacity: 0.6,
                }}
                aria-hidden="true"
              >
                0{item.step}
              </span>

              {/* Title */}
              <h3
                className="text-base font-semibold m-0"
                style={{ color: "var(--foreground)" }}
              >
                {item.title}
              </h3>

              {/* Description */}
              <p
                className="text-sm leading-relaxed m-0"
                style={{ color: "var(--text-body)" }}
              >
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default HowItWorks;
