import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MoonIcon, SunIcon } from "lucide-react";

import { DashboardHome } from "@/components/app/dashboard-home";
import { Logo } from "@/components/app/logo";
import { AuthProvider } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";

import { demoUsers, type StaffRole } from "./fixtures";
import { PreviewDialog, PreviewMode, ScrollBehavior, type Mode } from "./interactions";
import { setDemoRole } from "./mock-api";

const roles: Record<StaffRole, string> = { ADMIN: "Admin", DOCTOR: "Doctor", RECEPTIONIST: "Reception" };
const modes: { id: Mode; label: string; description: string }[] = [
  {
    id: "original",
    label: "Original",
    description: "The existing dashboard with its usual interactions.",
  },
  {
    id: "scroll",
    label: "Scroll reveal",
    description:
      "Scroll toward the cards. Today’s figures move into a compact bar, and each section reveals as it comes into view.",
  },
  {
    id: "flip",
    label: "Flipping cards",
    description: "Pick Flip for details on a side card, then flip back to its summary.",
  },
  {
    id: "focus",
    label: "Chart focus",
    description:
      "Open the expand control on an analytics panel. The same chart appears in a larger view.",
  },
];
const query = new URLSearchParams(location.search);
const initialRole = Object.keys(roles).find((key) => key.toLowerCase() === query.get("role")) as
  StaffRole | undefined;
const initialMode = modes.find((mode) => mode.id === query.get("mode"))?.id ?? "scroll";
setDemoRole(initialRole ?? "ADMIN");

function RoleDashboard({ role, mode }: { role: StaffRole; mode: Mode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 60_000, refetchOnWindowFocus: false, retry: false } },
      }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider initialUser={demoUsers[role]}>
        <PreviewMode value={mode}>
          <div id="dashboard">
            <DashboardHome />
          </div>
          {mode === "scroll" && <ScrollBehavior role={role} />}
        </PreviewMode>
      </AuthProvider>
    </QueryClientProvider>
  );
}
function App() {
  const [role, setRole] = useState<StaffRole>(initialRole ?? "ADMIN");
  const [mode, setMode] = useState<Mode>(
    initialRole === "RECEPTIONIST" && initialMode === "focus" ? "scroll" : initialMode,
  );
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  const [destination, setDestination] = useState<{ label?: string; href?: string } | null>(null);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  useEffect(() => {
    const handle = (event: Event) => {
      if (event instanceof CustomEvent) setDestination(event.detail);
    };
    window.addEventListener("preview-link", handle);
    return () => window.removeEventListener("preview-link", handle);
  }, []);
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.set("role", role.toLowerCase());
    url.searchParams.set("mode", mode);
    history.replaceState(null, "", url);
  }, [role, mode]);
  function chooseRole(next: StaffRole) {
    setDemoRole(next);
    setRole(next);
    if (next === "RECEPTIONIST" && mode === "focus") setMode("scroll");
  }
  return (
    <>
      <header className="preview-top">
        <div className="preview-width preview-mast">
          <Logo />
          <span className="preview-tag">Motion preview · Sample data</span>
          <Button
            size="icon-sm"
            variant="outline"
            aria-label={dark ? "Use light theme" : "Use dark theme"}
            onClick={() => setDark((value) => !value)}
          >
            {dark ? <SunIcon /> : <MoonIcon />}
          </Button>
        </div>
      </header>
      <main className="preview-width">
        <div className="preview-lead">
          <div className="preview-line">
            <h1 id="preview-heading" className="font-display text-3xl text-ink-heading" tabIndex={-1}>
              {roles[role]} dashboard
            </h1>
            <div className="preview-segment" role="group" aria-label="Dashboard role">
              {(Object.keys(roles) as StaffRole[]).map((item) => (
                <Button
                  key={item}
                  size="sm"
                  variant={role === item ? "secondary" : "ghost"}
                  aria-pressed={role === item}
                  onClick={() => chooseRole(item)}
                >
                  {roles[item]}
                </Button>
              ))}
            </div>
          </div>
          <div className="preview-options">
            <div className="preview-segment" role="group" aria-label="Motion demo">
              {modes
                .filter((item) => role !== "RECEPTIONIST" || item.id !== "focus")
                .map((item) => (
                  <Button
                    key={item.id}
                    size="sm"
                    variant={mode === item.id ? "secondary" : "ghost"}
                    aria-pressed={mode === item.id}
                    onClick={() => setMode(item.id)}
                  >
                    {item.label}
                  </Button>
                ))}
            </div>
            <p className="text-sm text-ink-muted" aria-live="polite">
              {modes.find((item) => item.id === mode)?.description}
            </p>
          </div>
        </div>
        <RoleDashboard key={role} role={role} mode={mode} />
      </main>
      <footer className="preview-width preview-footer text-sm text-ink-muted">
        <span>CaseFlow dashboard motion preview</span>
        <span>
          References <a href="https://skiper-ui.com/components">Skiper UI</a> ·{" "}
          <a href="https://ui.watermelon.sh/">Watermelon UI</a>
        </span>
      </footer>
      {destination && (
        <PreviewDialog
          title={destination.label || "Dashboard link"}
          note="This control opens the corresponding CaseFlow route in the full application."
          onDismiss={() => setDestination(null)}
        >
          <code>{destination.href}</code>
        </PreviewDialog>
      )}
    </>
  );
}

const mount = document.getElementById("preview");
if (mount) createRoot(mount).render(<App />);
