import Link from "next/link";

import { Logo } from "@/components/app/logo";
import { LightLines } from "@/components/fx/light-lines";
import { RotatingCaptions } from "@/components/fx/rotating-captions";

import { HeartbeatLottie } from "./heartbeat-lottie";

const CAPTIONS = [
  "A structured 12-step case history.",
  "Every visit on one timeline.",
  "Prescriptions ready to print as PDF.",
  "Each role sees only what it needs.",
];

/** Left half of the login screen (large screens only). */
export function BrandPanel() {
  return (
    <div className="relative isolate hidden flex-col justify-between overflow-hidden bg-inverse p-10 text-on-inverse-body lg:flex xl:p-14">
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
