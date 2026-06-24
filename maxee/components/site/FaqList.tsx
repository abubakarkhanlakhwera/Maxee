"use client";

import { ChevronDown } from "lucide-react";

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { FAQ_ITEMS } from "@/lib/site-content";

export function FaqList() {
  return (
    <section
      id="faq"
      className="section-pad"
      style={{ background: "var(--surface-soft)" }}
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
            FAQ
          </span>
        </div>

        {/* ── Heading ───────────────────────────────────────────── */}
        <h2
          className="font-display tracking-tight m-0"
          style={{
            fontSize: "clamp(2rem, 4vw, 3rem)",
            lineHeight: 1.1,
            color: "var(--foreground)",
            maxWidth: "640px",
            marginBottom: "56px",
          }}
        >
          Common questions
        </h2>

        {/* ── FAQ list ──────────────────────────────────────────── */}
        <div className="faq-list" style={{ maxWidth: "800px" }}>
          {FAQ_ITEMS.map((item) => (
            <Collapsible key={item.question}>
              <CollapsibleTrigger className="faq-trigger">
                <span>{item.question}</span>
                <ChevronDown
                  className="h-4 w-4"
                  style={{ flexShrink: 0, color: "var(--accent-soft)", transition: "transform 200ms ease" }}
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="faq-content">
                {item.answer}
              </CollapsibleContent>
            </Collapsible>
          ))}
        </div>
      </div>
    </section>
  );
}
