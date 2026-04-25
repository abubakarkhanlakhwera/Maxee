"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function FlowTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname) {
      return;
    }

    const query = window.location.search;
    const path = query ? `${pathname}${query}` : pathname;

    void fetch("/api/flow", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({
        eventName: "page_view",
        path,
        metadata: {
          source: "flow_tracker",
        },
      }),
      cache: "no-store",
      keepalive: true,
    });
  }, [pathname]);

  return null;
}
