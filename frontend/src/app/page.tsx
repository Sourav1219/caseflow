import { Suspense } from "react";
import { connection } from "next/server";

interface Health {
  status: string;
  db: boolean;
}

async function checkBackend(backend: string): Promise<string> {
  try {
    const res = await fetch(`${backend}/api/health/`, { cache: "no-store" });
    if (!res.ok) {
      return `Backend error: HTTP ${res.status}`;
    }
    const data = (await res.json()) as Health;
    return `Backend: ${data.status} / DB: ${data.db ? "connected" : "not connected"}`;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown error";
    return `Cannot reach backend at ${backend} (${msg}). Is Django running?`;
  }
}

async function HealthStatus() {
  await connection(); // always render at request time, never cache
  const backend = process.env.BACKEND_URL ?? "http://localhost:8000";
  return <p>{await checkBackend(backend)}</p>;
}

export default function Home() {
  return (
    <main style={{ padding: 24 }}>
      <h1>CaseFlow</h1>
      <Suspense fallback={<p>Checking backend…</p>}>
        <HealthStatus />
      </Suspense>
    </main>
  );
}
