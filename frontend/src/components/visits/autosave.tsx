"use client";

/**
 * Autosave for the case wizard. Every step calls `schedule(key, save)` on each change; the save runs
 * after 1.5 s without further changes for that key (so a step only PATCHes its own section). Saves for
 * the same key run one after another. Failures are kept: network or server errors retry by themselves
 * (every 5 s and when the browser comes back online); a rejected save (4xx, 500) waits for "Retry".
 * `flush()` saves everything now (Ctrl+S, step change, Complete). The tab warns before closing while
 * anything is unsaved; in-app links ask first only if a save has failed.
 * `hold(key, message, draft)`: a step has input Django would refuse, so it isn't sent. It counts as
 * unsaved, blocks Complete (`held`), and `recall(key)` gives the draft back when the step opens again,
 * so leaving a step never silently drops what was typed (audit VAL-06). `hold(key, null)` releases it.
 */
import { CheckIcon, CloudOffIcon, LoaderIcon, RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { isApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

type Saver = () => Promise<void>;
export type SaveStatus = "idle" | "pending" | "saving" | "saved" | "error" | "offline" | "held";

interface AutosaveApi {
  schedule: (key: string, save: Saver, delay?: number) => void;
  flush: () => Promise<boolean>;
  retry: () => void;
  hold: (key: string, message: string | null, draft?: unknown) => void;
  recall: <T>(key: string) => T | undefined;
  /** Sections with input that can't be saved yet: key -> what to fix. */
  held: Record<string, string>;
  status: SaveStatus;
  savedAt: Date | null;
  error: string | null;
  dirty: boolean;
}

const AutosaveContext = createContext<AutosaveApi | null>(null);
const DEBOUNCE_MS = 1500;
const RETRY_MS = 5000;

// Retry by themselves: no connection, or the server/proxy briefly unavailable. A 500 is a bug that
// would fail the same way every 5 s forever, so it waits for "Retry" like a refused save.
const retriable = (error: unknown) => !isApiError(error) || [0, 502, 503, 504].includes(error.status);

export function AutosaveProvider({ children }: { children: ReactNode }) {
  const pending = useRef(new Map<string, { save: Saver; timer: number }>());
  const chains = useRef(new Map<string, Promise<void>>());
  const failed = useRef(new Map<string, { save: Saver; error: unknown }>());
  const inFlight = useRef(0);
  const retryTimer = useRef<number | undefined>(undefined);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const drafts = useRef(new Map<string, unknown>());
  const heldMessages = useRef(new Map<string, string>());
  const [held, setHeld] = useState<Record<string, string>>({});

  const refresh = useCallback(() => {
    const anyFailed = failed.current.size > 0;
    setDirty(pending.current.size > 0 || inFlight.current > 0 || anyFailed || heldMessages.current.size > 0);
    if (inFlight.current > 0) setStatus("saving");
    else if (anyFailed) {
      const first = [...failed.current.values()][0]?.error;
      setError(isApiError(first) ? first.detail : "The server could not be reached.");
      setStatus(typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error");
    } else if (pending.current.size > 0) setStatus("pending");
    else if (heldMessages.current.size > 0) setStatus("held");
    else setStatus((current) => (current === "idle" || current === "held" ? "idle" : "saved"));
  }, []);

  const hold = useCallback(
    (key: string, message: string | null, draft?: unknown) => {
      if (message) drafts.current.set(key, draft);
      else drafts.current.delete(key);
      if ((heldMessages.current.get(key) ?? null) !== message) {
        if (message) heldMessages.current.set(key, message);
        else heldMessages.current.delete(key);
        setHeld(Object.fromEntries(heldMessages.current));
      }
      // Held input supersedes a save still waiting for the same section (it held older values).
      if (message) {
        const queued = pending.current.get(key);
        if (queued) window.clearTimeout(queued.timer);
        pending.current.delete(key);
      }
      queueMicrotask(refresh);
    },
    [refresh],
  );

  const recall = useCallback(<T,>(key: string) => drafts.current.get(key) as T | undefined, []);

  const execute = useCallback(
    (key: string, save: Saver): Promise<void> => {
      const previous = chains.current.get(key) ?? Promise.resolve();
      inFlight.current += 1;
      refresh();
      const run = previous
        .then(save)
        .then(() => {
          failed.current.delete(key);
          setSavedAt(new Date());
          setStatus("saved");
        })
        .catch((reason: unknown) => {
          failed.current.set(key, { save, error: reason });
        })
        .finally(() => {
          inFlight.current -= 1;
          refresh();
        });
      chains.current.set(key, run);
      return run;
    },
    [refresh],
  );

  const retryFailed = useCallback(() => {
    window.clearTimeout(retryTimer.current);
    const entries = [...failed.current.entries()];
    failed.current.clear();
    return Promise.all(entries.map(([key, { save }]) => execute(key, save)));
  }, [execute]);

  // Network and server errors retry on their own; rejected (4xx) saves wait for the user.
  useEffect(() => {
    if (status !== "error" && status !== "offline") return;
    if (![...failed.current.values()].some((entry) => retriable(entry.error))) return;
    retryTimer.current = window.setTimeout(() => void retryFailed(), RETRY_MS);
    return () => window.clearTimeout(retryTimer.current);
  }, [status, retryFailed]);

  const schedule = useCallback(
    (key: string, save: Saver, delay = DEBOUNCE_MS) => {
      const existing = pending.current.get(key);
      if (existing) window.clearTimeout(existing.timer);
      const timer = window.setTimeout(() => {
        pending.current.delete(key);
        void execute(key, save);
      }, delay);
      pending.current.set(key, { save, timer });
      refresh();
    },
    [execute, refresh],
  );

  const flush = useCallback(async () => {
    const queued = [...pending.current.entries()];
    pending.current.clear();
    for (const [, { timer }] of queued) window.clearTimeout(timer);
    await Promise.all([
      ...queued.map(([key, { save }]) => execute(key, save)),
      retryFailed(),
      ...chains.current.values(),
    ]);
    return failed.current.size === 0;
  }, [execute, retryFailed]);

  // Back online: try again straight away.
  useEffect(() => {
    const online = () => void retryFailed();
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [retryFailed]);

  // Closing or reloading the tab with unsaved changes: the browser asks first.
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);

  // In-app links: pending saves still go out when the wizard unmounts, so only ask when a save failed.
  useEffect(() => {
    const click = (event: MouseEvent) => {
      if (failed.current.size === 0) return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!link || link.getAttribute("target") === "_blank") return;
      if (!window.confirm("Some changes couldn't be saved yet. Leave this page and lose them?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, []);

  // Leaving the wizard: send whatever is still waiting.
  useEffect(() => {
    const queue = pending.current;
    return () => {
      for (const [key, { save, timer }] of queue) {
        window.clearTimeout(timer);
        void execute(key, save);
      }
      queue.clear();
    };
  }, [execute]);

  const value = useMemo<AutosaveApi>(
    () => ({
      schedule,
      flush,
      retry: () => void retryFailed(),
      hold,
      recall,
      held,
      status,
      savedAt,
      error,
      dirty,
    }),
    [schedule, flush, retryFailed, hold, recall, held, status, savedAt, error, dirty],
  );
  return <AutosaveContext.Provider value={value}>{children}</AutosaveContext.Provider>;
}

export function useAutosave(): AutosaveApi {
  const value = useContext(AutosaveContext);
  if (!value) throw new Error("useAutosave must be used inside <AutosaveProvider>.");
  return value;
}

const time = (date: Date) =>
  new Intl.DateTimeFormat("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(date);

/** Saving… / Saved · 11:42 / Offline / Couldn't save · Retry. */
export function AutosaveChip({ className }: { className?: string }) {
  const { status, savedAt, error, retry } = useAutosave();
  const base = "inline-flex h-8 items-center gap-1.5 rounded-pill px-3 text-xs font-medium";

  if (status === "saving")
    return (
      <span role="status" className={cn(base, "bg-subtle text-ink-body", className)}>
        <LoaderIcon className="size-3.5 animate-spin motion-reduce:animate-none" /> Saving…
      </span>
    );
  if (status === "offline")
    return (
      <span role="status" className={cn(base, "bg-status-waiting-bg text-status-waiting-text", className)}>
        <CloudOffIcon className="size-3.5" /> Offline · will retry
      </span>
    );
  if (status === "error")
    return (
      <button
        type="button"
        onClick={retry}
        title={error ?? undefined}
        className={cn(base, "bg-status-urgent-bg text-status-urgent-text hover:underline", className)}
      >
        <TriangleAlertIcon className="size-3.5" /> Couldn&apos;t save · Retry{" "}
        <RotateCwIcon className="size-3" />
      </button>
    );
  if (status === "held")
    return (
      <span role="status" className={cn(base, "bg-status-waiting-bg text-status-waiting-text", className)}>
        <TriangleAlertIcon className="size-3.5" /> Not saved · fix the highlighted fields
      </span>
    );
  if (status === "pending")
    return (
      <span role="status" className={cn(base, "bg-subtle text-ink-muted", className)}>
        Unsaved changes
      </span>
    );
  if (status === "saved" && savedAt)
    return (
      <span role="status" className={cn(base, "bg-status-active-bg text-status-active-text", className)}>
        <CheckIcon className="size-3.5" /> Saved · {time(savedAt)}
      </span>
    );
  return (
    <span role="status" className={cn(base, "bg-subtle text-ink-muted", className)}>
      Autosave on
    </span>
  );
}
