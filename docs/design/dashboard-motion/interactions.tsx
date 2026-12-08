import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Maximize2Icon, RotateCwIcon, XIcon } from "lucide-react";

import { DashboardCard } from "@/components/dashboard/dashboard-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import { queueFor, type StaffRole } from "./fixtures";

export type Mode = "original" | "scroll" | "flip" | "focus";
export const PreviewMode = createContext<Mode>("original");
const motionPreference = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const sections = [
  ["preview-today", "Today"],
  ["preview-activity", "Activity"],
  ["preview-analytics", "Analytics"],
];

function bannerFigures(role: StaffRole) {
  const queue = queueFor(role);
  if (role === "ADMIN")
    return [
      ["Seen today", queue.done.length],
      ["Waiting now", queue.waiting.length],
      ["Active staff", 5],
    ] as const;
  if (role === "DOCTOR")
    return [
      ["Seen today", queue.done.length],
      ["Waiting", queue.waiting.length],
      ["To come", queue.booked.length],
    ] as const;
  return [
    ["Checked in", queue.waiting.length + queue.in_consultation.length + queue.done.length],
    ["Waiting", queue.waiting.length],
    ["Still to come", queue.booked.length],
  ] as const;
}

export function ScrollBehavior({ role }: { role: StaffRole }) {
  const [visible, setVisible] = useState(false);
  const [active, setActive] = useState("preview-today");
  const dock = useRef<HTMLElement>(null);
  const progress = useRef<HTMLSpanElement>(null);
  const destinations = role === "RECEPTIONIST" ? sections.slice(0, 2) : sections;
  useEffect(() => {
    const hero = document.getElementById("preview-today");
    const dashboard = document.getElementById("dashboard");
    if (!hero || !dashboard) return;
    const revealed = new WeakSet<Element>();
    let frame = 0;
    const reveal = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          reveal.unobserve(target);
          revealed.add(target);
          if (motionPreference() || target.contains(document.activeElement)) continue;
          // A short, one-time reveal patterned on Skiper's scroll examples.
          target.animate(
            [
              { opacity: 0.25, transform: "translateY(14px)" },
              { opacity: 1, transform: "none" },
            ],
            {
              duration: 245,
              easing: "cubic-bezier(.16,1,.3,1)",
            },
          );
        }
      },
      { rootMargin: "0px 0px -18px 0px", threshold: 0 },
    );
    const targets = () =>
      dashboard.querySelectorAll("[data-scroll-reveal]").forEach((node) => {
        if (!revealed.has(node)) reveal.observe(node);
      });
    // The analytics panels arrive asynchronously and may re-render after a period change.
    const changes = new MutationObserver(targets);
    changes.observe(dashboard, { childList: true, subtree: true });
    targets();
    const update = () => {
      frame = 0;
      const passed = hero.getBoundingClientRect().bottom < 16;
      setVisible(passed);
      const at = (dock.current?.offsetHeight ?? 60) + 40;
      const current = sections.reduce((latest, [id]) => {
        const section = document.getElementById(id);
        return section && section.getBoundingClientRect().top <= at ? id : latest;
      }, "preview-today");
      setActive(current);
      const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
      if (progress.current)
        progress.current.style.transform = "scaleX(" + Math.min(1, scrollY / max) + ")";
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    addEventListener("scroll", request, { passive: true });
    addEventListener("resize", request);
    return () => {
      reveal.disconnect();
      changes.disconnect();
      cancelAnimationFrame(frame);
      removeEventListener("scroll", request);
      removeEventListener("resize", request);
    };
  }, []);
  const jump = (id: string) => {
    if (id === "preview-today") {
      scrollTo({ top: 0, behavior: motionPreference() ? "instant" : "smooth" });
      document.getElementById("preview-heading")?.focus({ preventScroll: true });
      return;
    }
    const section = document.getElementById(id);
    if (!section) return;
    const offset = (dock.current?.offsetHeight ?? 60) + 12;
    const top = section.getBoundingClientRect().top + scrollY - offset;
    scrollTo({ top, behavior: motionPreference() ? "instant" : "smooth" });
    const heading = section.querySelector<HTMLElement>("h2");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  };
  return (
    <aside
      ref={dock}
      className="dock"
      data-visible={visible}
      inert={!visible}
      aria-label="Today at a glance"
    >
      <div className="dock-row">
        <strong className="dock-title">Today</strong>
        <dl>
          {bannerFigures(role).map(([label, value]) => (
            <div key={label}>
              <dd>{value}</dd>
              <dt>{label}</dt>
            </div>
          ))}
        </dl>
        <nav aria-label="Dashboard sections">
          {destinations.map(([id, label]) => (
            <Button
              key={id}
              size="sm"
              variant={active === id ? "secondary" : "ghost"}
              aria-current={active === id ? "location" : undefined}
              onClick={() => jump(id)}
            >
              {label}
            </Button>
          ))}
        </nav>
      </div>
      <div className="dock-progress" aria-hidden>
        <span ref={progress} />
      </div>
    </aside>
  );
}

const reverse: Record<string, { title: string; rows: [string, string][] }> = {
  Staff: {
    title: "Staff on duty",
    rows: [
      ["Dr. Mira Shah", "09:00–16:00"],
      ["Dr. Kabir Sen", "10:00–17:00"],
      ["Front desk", "2 active"],
    ],
  },
  "Clinic settings": {
    title: "Booking schedule",
    rows: [
      ["Next closed day", "Sunday"],
      ["Appointment interval", "15 min"],
      ["Clinic time zone", "Asia/Kolkata"],
    ],
  },
  "Drafts to finish": {
    title: "Draft progress",
    rows: [
      ["Aarav Patil", "Review remaining"],
      ["Diya Nair", "Plan and review"],
    ],
  },
  "Your next bookings": {
    title: "Booking status",
    rows: [
      ["Confirmed", "3"],
      ["Awaiting confirmation", "1"],
    ],
  },
  "Waiting room": {
    title: "Queue breakdown",
    rows: [
      ["Waiting", "4"],
      ["In consultation", "1"],
      ["Done", "12"],
    ],
  },
  "New this week": {
    title: "Registrations",
    rows: [
      ["This week", "9"],
      ["Previous week", "7"],
    ],
  },
};

export function MotionCard(props: ComponentProps<typeof DashboardCard>) {
  const mode = useContext(PreviewMode);
  const details = reverse[props.title];
  const [flipped, setFlipped] = useState(false);
  const detailsId = useId();
  if (mode !== "flip" || !details) return <DashboardCard {...props} />;
  return (
    <div className="flip-shell">
      <div className="flip-frame" data-flipped={flipped}>
        <div className="flip-face flip-front" inert={flipped} aria-hidden={flipped || undefined}>
          <DashboardCard {...props} />
        </div>
        <div
          id={detailsId}
          className="flip-face flip-back"
          inert={!flipped}
          aria-hidden={!flipped || undefined}
        >
          <DashboardCard title={details.title} follow={props.follow} className="min-h-fit flex-auto">
            <dl className="flip-facts">
              {details.rows.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </DashboardCard>
        </div>
      </div>
      <Button
        variant="ghost"
        size="sm"
        className="flip-toggle"
        aria-controls={detailsId}
        aria-expanded={flipped}
        aria-label={(flipped ? "Back to " : "Show details for ") + props.title}
        onClick={() => setFlipped((state) => !state)}
      >
        <RotateCwIcon />
        {flipped ? "Back to summary" : "Flip for details"}
      </Button>
    </div>
  );
}

export function PreviewDialog({
  title,
  note,
  children,
  onDismiss,
  origin,
  wide = false,
}: {
  title: string;
  note?: string;
  children?: ReactNode;
  onDismiss: () => void;
  origin?: DOMRect | null;
  wide?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    let opening: Animation | undefined;
    if (origin && !motionPreference()) {
      const target = node.getBoundingClientRect();
      const dx = origin.left + origin.width / 2 - (target.left + target.width / 2);
      const dy = origin.top + origin.height / 2 - (target.top + target.height / 2);
      const scale = Math.max(0.86, Math.min(1, origin.width / target.width));
      const limit = (value: number) => Math.max(-64, Math.min(64, value));
      opening = node.animate(
        [
          {
            opacity: 0.35,
            transform: "translate(" + limit(dx) + "px, " + limit(dy) + "px) scale(" + scale + ")",
          },
          { opacity: 1, transform: "none" },
        ],
        { duration: 250, easing: "cubic-bezier(.16,1,.3,1)" },
      );
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      opening?.cancel();
      node.close();
      document.body.style.overflow = previous;
    };
  }, [origin]);
  return (
    <dialog
      ref={dialog}
      className={wide ? "preview-dialog preview-dialog-wide" : "preview-dialog"}
      aria-labelledby={titleId}
      data-from-panel={Boolean(origin)}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        const box = event.currentTarget.getBoundingClientRect();
        if (
          event.clientX < box.left ||
          event.clientX > box.right ||
          event.clientY < box.top ||
          event.clientY > box.bottom
        )
          onDismiss();
      }}
    >
      <div className="preview-dialog-title">
        <h2 id={titleId} className="font-display text-2xl">
          {title}
        </h2>
        <Button aria-label="Close" autoFocus size="icon-sm" variant="outline" onClick={onDismiss}>
          <XIcon />
        </Button>
      </div>
      {note && <p className="text-sm text-ink-muted">{note}</p>}
      {children && <div className="preview-dialog-body">{children}</div>}
    </dialog>
  );
}

export function MotionPanel({
  title,
  note,
  className,
  children,
}: {
  title: string;
  note?: string;
  className?: string;
  children: ReactNode;
}) {
  const mode = useContext(PreviewMode);
  const [origin, setOrigin] = useState<DOMRect | null>(null);
  const control = useRef<HTMLButtonElement>(null);
  const dismiss = () => {
    setOrigin(null);
    requestAnimationFrame(() => control.current?.focus({ preventScroll: true }));
  };
  return (
    <section
      data-scroll-reveal=""
      className={cn("min-w-0 rounded-lg border border-line bg-card p-6 shadow-highlight", className)}
    >
      {mode === "focus" ? (
        <div className="panel-heading">
          <h3 className="font-display text-xl text-ink-heading">{title}</h3>
          <Button
            ref={control}
            variant="outline"
            size="icon-sm"
            aria-label={"Focus on " + title}
            aria-haspopup="dialog"
            onClick={(event) =>
              setOrigin(event.currentTarget.closest("section")!.getBoundingClientRect())
            }
          >
            <Maximize2Icon />
          </Button>
        </div>
      ) : (
        <h3 className="font-display text-xl text-ink-heading">{title}</h3>
      )}
      {note && <p className="mt-0.5 text-sm text-ink-muted">{note}</p>}
      <div className="mt-5">{children}</div>
      {origin && mode === "focus" && (
        <PreviewDialog title={title} note={note} onDismiss={dismiss} origin={origin} wide>
          {children}
        </PreviewDialog>
      )}
    </section>
  );
}
