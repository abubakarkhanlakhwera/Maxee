import { Check, CircleDollarSign, Code, KeyRound, ShieldCheck } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { trustPoints } from "@/lib/site-content";

function iconForLabel(label: string): LucideIcon {
  const l = label.toLowerCase();
  if (l.includes("key") || l.includes("byok")) return KeyRound;
  if (l.includes("open source") || l.includes("agpl")) return Code;
  if (l.includes("dollar") || l.includes("cost") || l.includes("track")) return CircleDollarSign;
  if (l.includes("local") || l.includes("private") || l.includes("privacy")) return ShieldCheck;
  return Check;
}

export function TrustStrip() {
  return (
    <div
      className="py-6"
      style={{
        background: "var(--surface-soft)",
        borderTop: "1px solid var(--line)",
        borderBottom: "1px solid var(--line)",
      }}
    >
      <div className="site-container">
        <ul
          className="flex flex-wrap items-center justify-center gap-x-10 gap-y-3 list-none m-0 p-0"
          role="list"
        >
          {trustPoints.map((point) => {
            const Icon = iconForLabel(point.label);
            return (
              <li key={point.label} className="flex items-center gap-2">
                <Icon
                  size={16}
                  aria-hidden="true"
                  className="shrink-0"
                  style={{ color: "var(--accent)" }}
                />
                <span
                  className="text-sm font-medium"
                  style={{ color: "var(--text-body)" }}
                >
                  {point.label}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export default TrustStrip;
