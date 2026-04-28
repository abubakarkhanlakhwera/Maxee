"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import {
  Float,
  Sparkles,
  Stars,
  MeshTransmissionMaterial,
  Environment,
} from "@react-three/drei";
import { useRef } from "react";
import type { Group, Mesh } from "three";

type HeroQuality = "full" | "lite";

type DynamicGlassCoreProps = {
  quality: HeroQuality;
  animated: boolean;
};

function DynamicGlassCore({ quality, animated }: DynamicGlassCoreProps) {
  const meshRef = useRef<Mesh>(null);
  const segments = quality === "lite" ? 32 : 64;

  useFrame((_, delta) => {
    if (!animated) return;
    const mesh = meshRef.current;
    if (!mesh) return;
    mesh.rotation.y += delta * 0.15;
    mesh.rotation.x += delta * 0.08;
  });

  const core = (
    <mesh ref={meshRef}>
      <sphereGeometry args={[1.5, segments, segments]} />
      {quality === "lite" ? (
        <meshStandardMaterial color="#9fb9d4" roughness={0.35} metalness={0.15} />
      ) : (
        <MeshTransmissionMaterial
          transmission={1}
          thickness={0.9}
          roughness={0.16}
          chromaticAberration={0.02}
          anisotropicBlur={0.06}
          distortion={0.14}
          distortionScale={0.14}
          temporalDistortion={0.04}
          backside={true}
          backsideThickness={0.35}
          color="#9fb9d4"
        />
      )}
    </mesh>
  );

  if (!animated) {
    return core;
  }

  return (
    <Float speed={1.8} rotationIntensity={0.8} floatIntensity={1.5}>
      {core}
    </Float>
  );
}

function AmbientOrbs({ animated }: { animated: boolean }) {
  const groupRef = useRef<Group>(null);
  
  useFrame((state) => {
    if (!animated) return;
    const group = groupRef.current;
    if (!group) return;
    group.rotation.y = state.clock.elapsedTime * 0.12;
    group.rotation.x = Math.sin(state.clock.elapsedTime * 0.2) * 0.1;
  });

  return (
    <group ref={groupRef}>
      {/* Cool blue distant orb */}
      <mesh position={[-3, 1, -4]}>
        <sphereGeometry args={[0.9, 32, 32]} />
        <meshBasicMaterial color="#8fc6f2" toneMapped={false} />
        <pointLight intensity={0.55} color="#8fc6f2" distance={7} />
      </mesh>
      
      {/* Vibrant purple lower orb */}
      <mesh position={[2.5, -1.8, -5]}>
        <sphereGeometry args={[1.1, 32, 32]} />
        <meshBasicMaterial color="#7f7be6" toneMapped={false} />
        <pointLight intensity={0.45} color="#7f7be6" distance={8} />
      </mesh>
      
      {/* Warm accent orb */}
      <mesh position={[0, 3, -6]}>
        <sphereGeometry args={[0.68, 32, 32]} />
        <meshBasicMaterial color="#f8d9a4" toneMapped={false} />
        <pointLight intensity={0.38} color="#f8d9a4" distance={7} />
      </mesh>
    </group>
  );
}

function SceneContents({ quality }: { quality: HeroQuality }) {
  const isLite = quality === "lite";
  const animated = !isLite;

  return (
    <>
      <color attach="background" args={["#06080c"]} />
      <fog attach="fog" args={["#06080c", 6, 20]} />

      <ambientLight intensity={isLite ? 0.1 : 0.08} />
      {!isLite && <Environment preset="night" />}

      <DynamicGlassCore quality={quality} animated={animated} />
      <AmbientOrbs animated={animated} />

      {!isLite && (
        <>
          <Sparkles
            count={34}
            scale={[6, 6, 6]}
            size={1.9}
            speed={0.4}
            noise={0.4}
            color="#95bfe6"
            opacity={0.35}
          />
          <Stars
            radius={25}
            depth={30}
            count={900}
            factor={1.8}
            saturation={0}
            fade
            speed={0.6}
          />
        </>
      )}
    </>
  );
}

export default function HeroSceneCanvas({
  quality,
}: {
  quality: HeroQuality;
}) {
  const isLite = quality === "lite";

  return (
    <Canvas
      camera={{ position: [0, 0, 7.5], fov: 38 }}
      dpr={isLite ? [1, 1.1] : [1, 1.5]}
      gl={{
        antialias: !isLite,
        alpha: true,
        powerPreference: isLite ? "low-power" : "high-performance",
      }}
      performance={{ min: isLite ? 0.5 : 0.75 }}
      frameloop={isLite ? "demand" : "always"}
      flat
      className="hero-canvas"
    >
      <SceneContents quality={quality} />
    </Canvas>
  );
}
