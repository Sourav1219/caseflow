"use client";

/**
 * Hero 3D scene: an original low-poly heart that slowly sways from side to side, beats softly, tilts toward the cursor
 * and sits in a cloud of floating particles. Loaded only on the client (next/dynamic, ssr: false)
 * by HeroVisual, after the hero text has painted.
 *
 * The heart is built here, not downloaded: every vertex of an icosphere is pushed out along its
 * direction until it meets Taubin's heart surface (x² + 9/4·y² + z² − 1)³ − x²z³ − 9/80·y²z³ = 0, and
 * flat shading shows the facets. Colours are read from the theme's CSS variables (--sage, --clay),
 * so the scene follows light/dark without any colour values in code. Device pixel ratio is capped
 * at 1.5 and rendering pauses while the canvas is off screen.
 */
import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { Color, IcosahedronGeometry, MathUtils, Vector3, type Group, type Points } from "three";

import { cn } from "@/lib/utils";

/** < 0 inside the heart, > 0 outside. Three.js axes: y is up, z is depth. */
function heartField(x: number, y: number, z: number): number {
  const a = x * x + 2.25 * z * z + y * y - 1;
  return a * a * a - x * x * y * y * y - 0.1125 * z * z * y * y * y;
}

function buildHeartGeometry(detail: number): IcosahedronGeometry {
  const geometry = new IcosahedronGeometry(1, detail);
  const position = geometry.getAttribute("position");
  const dir = new Vector3();
  for (let i = 0; i < position.count; i++) {
    dir.fromBufferAttribute(position, i).normalize();
    // March outwards to the first sign change, then refine by bisection.
    let outer = 0.02;
    while (outer < 2.5 && heartField(dir.x * outer, dir.y * outer, dir.z * outer) < 0) outer += 0.02;
    let inner = outer - 0.02;
    for (let step = 0; step < 18; step++) {
      const mid = (inner + outer) / 2;
      if (heartField(dir.x * mid, dir.y * mid, dir.z * mid) < 0) inner = mid;
      else outer = mid;
    }
    position.setXYZ(i, dir.x * inner, dir.y * inner, dir.z * inner);
  }
  geometry.computeVertexNormals();
  geometry.center();
  return geometry;
}

/** Small deterministic PRNG (mulberry32), so particles are the same on every load. */
function random(seed: number): () => number {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function subscribeToTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "style"],
  });
  return () => observer.disconnect();
}

/** The current value of a theme CSS variable; updates when next-themes switches the class. */
function useCssVar(name: string): string {
  return useSyncExternalStore(
    subscribeToTheme,
    () =>
      // The public pages scope the ochre accent to `.landing-accent`, so read from there when it exists.
      getComputedStyle(document.querySelector(".landing-accent") ?? document.documentElement)
        .getPropertyValue(name)
        .trim(),
    () => "",
  );
}

/** A two-bump "lub-dub" every 1.6 s (0..1). */
function beat(time: number): number {
  const phase = time % 1.6;
  const bump = (centre: number) => Math.exp(-((phase - centre) ** 2) / 0.003);
  return bump(0.12) + 0.55 * bump(0.36);
}

function Heart({ color, pointer }: { color: Color; pointer: RefObject<{ x: number; y: number }> }) {
  const tilt = useRef<Group>(null);
  const spin = useRef<Group>(null);
  const geometry = useMemo(() => buildHeartGeometry(3), []);

  useFrame((state, delta) => {
    if (!tilt.current || !spin.current) return;
    const { x, y } = pointer.current;
    tilt.current.rotation.x = MathUtils.damp(tilt.current.rotation.x, -y * 0.3, 3, delta);
    tilt.current.rotation.z = MathUtils.damp(tilt.current.rotation.z, -x * 0.12, 3, delta);
    const sway = Math.sin(state.clock.elapsedTime * 0.35) * 0.65 + x * 0.35;
    spin.current.rotation.y = MathUtils.damp(spin.current.rotation.y, sway, 2, delta);
    spin.current.scale.setScalar(1 + beat(state.clock.elapsedTime) * 0.035);
  });

  return (
    <group ref={tilt}>
      <group ref={spin}>
        <mesh geometry={geometry} scale={1.05}>
          <meshStandardMaterial color={color} flatShading roughness={0.5} metalness={0.08} />
        </mesh>
      </group>
    </group>
  );
}

function Particles({ color, count = 160 }: { color: Color; count?: number }) {
  const ref = useRef<Points>(null);
  const positions = useMemo(() => {
    const next = random(42);
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const radius = 1.7 + next() * 1.3;
      const theta = next() * Math.PI * 2;
      const phi = Math.acos(2 * next() - 1);
      array[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      array[i * 3 + 1] = radius * Math.cos(phi) * 0.8;
      array[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta) * 0.6;
    }
    return array;
  }, [count]);

  useFrame((state, delta) => {
    if (!ref.current) return;
    ref.current.rotation.y -= delta * 0.05;
    ref.current.position.y = Math.sin(state.clock.elapsedTime * 0.4) * 0.06;
  });

  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial
        color={color}
        size={0.035}
        sizeAttenuation
        transparent
        opacity={0.8}
        depthWrite={false}
      />
    </points>
  );
}

export interface HeartSceneProps {
  className?: string;
  /** Called after the first frame has rendered (used to cross-fade from the SVG fallback). */
  onReady?: () => void;
}

export function HeartScene({ className, onReady }: HeartSceneProps) {
  const wrapper = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const [visible, setVisible] = useState(true);
  const sage = useCssVar("--sage");
  const clay = useCssVar("--clay");
  const heartColor = useMemo(() => new Color(sage || "gray"), [sage]);
  const particleColor = useMemo(() => new Color(clay || "gray"), [clay]);

  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      pointer.current = {
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: (event.clientY / window.innerHeight) * 2 - 1,
      };
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    if (wrapper.current) observer.observe(wrapper.current);
    return () => {
      window.removeEventListener("pointermove", onMove);
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={wrapper} aria-hidden className={cn("size-full", className)}>
      <Canvas
        dpr={[1, 1.5]}
        frameloop={visible ? "always" : "never"}
        camera={{ position: [0, 0, 5.2], fov: 38 }}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
        onCreated={() => requestAnimationFrame(() => onReady?.())}
      >
        <ambientLight intensity={1.1} />
        <directionalLight position={[3, 4, 5]} intensity={2.4} />
        <directionalLight position={[-4, -2, -3]} intensity={0.7} />
        <Heart color={heartColor} pointer={pointer} />
        <Particles color={particleColor} />
      </Canvas>
    </div>
  );
}
