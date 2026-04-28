"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";

const HeroSceneCanvas = dynamic(() => import("./HeroSceneCanvas"), {
  ssr: false,
  loading: () => <div className="hero-scene-fallback" aria-hidden="true" />,
});

type HeroQuality = "full" | "lite" | "off";

export default function HeroScene() {
  const [quality, setQuality] = useState<HeroQuality>("off");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const narrowQuery = window.matchMedia("(max-width: 900px)");

    const getQuality = (): HeroQuality => {
      if (reduceMotionQuery.matches) {
        return "off";
      }

      const connection = (
        navigator as Navigator & { connection?: { saveData?: boolean } }
      ).connection;
      const saveData = Boolean(connection?.saveData);
      const deviceMemory = (
        navigator as Navigator & { deviceMemory?: number }
      ).deviceMemory;
      const lowMemory = typeof deviceMemory === "number" && deviceMemory <= 4;
      const cores = navigator.hardwareConcurrency || 0;
      const lowCores = cores > 0 && cores <= 4;
      const isNarrow = narrowQuery.matches;

      if (saveData || lowMemory || lowCores || isNarrow) {
        return "lite";
      }

      return "full";
    };

    const updateQuality = () => setQuality(getQuality());
    updateQuality();

    reduceMotionQuery.addEventListener?.("change", updateQuality);
    narrowQuery.addEventListener?.("change", updateQuality);

    return () => {
      reduceMotionQuery.removeEventListener?.("change", updateQuality);
      narrowQuery.removeEventListener?.("change", updateQuality);
    };
  }, []);

  useEffect(() => {
    if (quality === "off") {
      setReady(false);
      return;
    }

    let cancelled = false;
    let idleHandle: number | null = null;
    let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
    const idleCallbacks = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    const requestIdleCallback = idleCallbacks.requestIdleCallback;
    const cancelIdleCallback = idleCallbacks.cancelIdleCallback;

    const start = () => {
      if (!cancelled) {
        setReady(true);
      }
    };

    if (requestIdleCallback) {
      idleHandle = requestIdleCallback(start, { timeout: 1200 });
    } else {
      timeoutHandle = setTimeout(start, 600);
    }

    return () => {
      cancelled = true;
      if (idleHandle !== null && cancelIdleCallback) {
        cancelIdleCallback(idleHandle);
      }
      if (timeoutHandle !== null) {
        clearTimeout(timeoutHandle);
      }
    };
  }, [quality]);

  if (quality === "off" || !ready) {
    return (
      <div className="hero-scene-shell" role="presentation" aria-hidden="true">
        <div className="hero-scene-fallback" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="hero-scene-shell" role="presentation" aria-hidden="true">
      <HeroSceneCanvas quality={quality} />
    </div>
  );
}
