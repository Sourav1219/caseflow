import { connection } from "next/server";

interface Health {
  status: string;
  db: boolean;
}

async function checkBackend(backend: string): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await fetch(`${backend}/api/health/`, { cache: "no-store" });
    // 503 still carries the body: Django is up but its database isn't.
    if (!res.ok && res.status !== 503) return { ok: false, message: `Backend error: HTTP ${res.status}` };
    const data = (await res.json()) as Health;
    return {
      ok: data.db,
      message: `Backend: ${data.status} / DB: ${data.db ? "connected" : "not connected"}`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown error";
    return { ok: false, message: `Cannot reach backend at ${backend} (${msg}). Is Django running?` };
  }
}

/** Server component: shows whether Django and its database are reachable (the Phase 1 health check). */
export async function BackendStatus() {
  await connection(); // always render at request time, never cache
  const backend = process.env.BACKEND_URL ?? "http://localhost:8000";
  const { ok, message } = await checkBackend(backend);
  return (
    <p className="inline-flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <span
        aria-hidden
        className={`size-2 rounded-full ${ok ? "bg-success-foreground" : "bg-alert-foreground"}`}
      />
      {message}
    </p>
  );
}
