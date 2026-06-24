import Image from "next/image";
import { trustPoints } from "@/lib/site-content";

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
          {trustPoints.map((point) => (
            <li key={point.label} className="flex items-center gap-2">
              {point.icon ? (
                <Image
                  src={`/badges/${point.icon}`}
                  alt=""
                  width={18}
                  height={18}
                  className="shrink-0 opacity-70"
                  aria-hidden="true"
                />
              ) : (
                <span
                  className="block h-1.5 w-1.5 rounded-full shrink-0"
                  style={{ background: "var(--accent-soft)" }}
                  aria-hidden="true"
                />
              )}
              <span
                className="text-sm font-medium"
                style={{ color: "var(--text-body)" }}
              >
                {point.label}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default TrustStrip;
