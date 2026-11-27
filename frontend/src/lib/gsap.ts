"use client";

/**
 * GSAP setup: plugins are registered exactly once, here. Import gsap, ScrollTrigger and useGSAP
 * from "@/lib/gsap" (never straight from "gsap") so registration is guaranteed.
 * GSAP is for public pages (landing, about, login); inside the app use the `motion` presets.
 */
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

let registered = false;

export function registerGsap(): void {
  if (registered || typeof window === "undefined") return;
  gsap.registerPlugin(useGSAP, ScrollTrigger);
  registered = true;
}

registerGsap();

export { gsap, ScrollTrigger, useGSAP };
