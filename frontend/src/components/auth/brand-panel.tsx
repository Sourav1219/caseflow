import Link from "next/link";

import { Logo } from "@/components/app/logo";
import { LightLines } from "@/components/fx/light-lines";
import { RotatingCaptions } from "@/components/fx/rotating-captions";

import { HeartbeatLottie } from "./heartbeat-lottie";

const CAPTIONS = [
  "A structured 8-step case history.",
  "Every visit on one timeline.",
  "Prescriptions ready to print as PDF.",
  "Each role sees only what it needs.",
];

/**
 * Left half of the login and sign-up screens (large screens only). Always exactly one screen tall and
 * pinned while the form beside it scrolls, so a longer form (sign-up) doesn't stretch the drawing.
 */
export function BrandPanel() {
  return (
    <div className="relative isolate hidden h-dvh flex-col justify-between overflow-hidden bg-inverse p-10 text-on-inverse-body lg:sticky lg:top-0 lg:flex lg:self-start xl:p-14">
      <LightLines tone="inverse" columns={8} className="-z-10" />
      <Link href="/" aria-label="CaseFlow home" className="w-fit rounded-md no-underline">
        <Logo inverse />
      </Link>
      <HeartbeatLottie className="mx-auto max-w-md" />
      <div>
        <p className="font-display text-4xl text-balance text-on-inverse xl:text-5xl">
          Case taking, done properly.
        </p>
        <RotatingCaptions captions={CAPTIONS} className="mt-4 text-lg" />
      </div>
    </div>
  );
}
