/**
 * Full-page status screen (403, 404): the code rises in digit by digit, a heartbeat line draws
 * across, and the card has Skiper's mouse follower.
 */
import { DashboardLink } from "@/components/auth/dashboard-link";
import { MouseFollowCard } from "@/components/fx/mouse-follow-card";
import { WordStagger } from "@/components/fx/word-stagger";

export function StatusScreen({ code, title, message }: { code: string; title: string; message: string }) {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <MouseFollowCard className="w-full max-w-lg px-6 py-12 text-center sm:px-12">
        <p className="sr-only">Error {code}</p>
        <div aria-hidden>
          <WordStagger
            as="p"
            text={code.split("").join(" ")}
            stagger={0.12}
            className="font-display text-8xl leading-none tracking-wide sm:text-9xl"
          />
        </div>
        <svg aria-hidden viewBox="0 0 320 48" className="mx-auto mt-4 h-12 w-full max-w-xs">
          <path
            d="M0 24H104L116 12L126 24H142L154 2L170 46L182 24H204L216 16L228 24H320"
            fill="none"
            pathLength={1}
            strokeDasharray="1"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-draw stroke-sage"
          />
        </svg>
        <h1 className="mt-6 font-display text-3xl">{title}</h1>
        <p className="mt-2 mb-8 text-ink-muted">{message}</p>
        <DashboardLink />
      </MouseFollowCard>
    </main>
  );
}
