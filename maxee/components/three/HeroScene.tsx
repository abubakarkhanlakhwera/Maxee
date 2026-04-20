"use client";

import dynamic from "next/dynamic";

const HeroSceneCanvas = dynamic(() => import("./HeroSceneCanvas"), {
  ssr: false,
  loading: () => <div className="hero-scene-fallback" aria-hidden="true" />,
});

export default function HeroScene() {
  return (
    <div className="hero-scene-shell" role="presentation" aria-hidden="true">
      <HeroSceneCanvas />
    </div>
  );
}
