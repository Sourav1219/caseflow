import { Badge } from "@/components/ui/badge";

/** Theme variables as Tailwind classes, so swatches follow the active theme (light/dark). */
const SWATCHES: { name: string; token: string; className: string }[] = [
  { name: "paper (page)", token: "--paper", className: "bg-paper" },
  { name: "card", token: "--card", className: "bg-card" },
  { name: "mist", token: "--mist", className: "bg-mist" },
  { name: "subtle", token: "--subtle", className: "bg-subtle" },
  { name: "pine", token: "--pine", className: "bg-pine" },
  { name: "pine hover", token: "--pine-hover", className: "bg-pine-hover" },
  { name: "sage", token: "--sage", className: "bg-sage" },
  { name: "clay", token: "--clay", className: "bg-clay" },
  { name: "clay text", token: "--clay-text", className: "bg-clay-text" },
  { name: "clay tint", token: "--clay-tint", className: "bg-clay-tint" },
  { name: "ochre", token: "--ochre", className: "bg-ochre" },
  { name: "ochre tint", token: "--ochre-tint", className: "bg-ochre-tint" },
  { name: "ink heading", token: "--ink-heading", className: "bg-ink-heading" },
  { name: "ink body", token: "--ink-body", className: "bg-ink-body" },
  { name: "ink muted", token: "--ink-muted", className: "bg-ink-muted" },
  { name: "line", token: "--line", className: "bg-line" },
  { name: "line soft", token: "--line-soft", className: "bg-line-soft" },
  { name: "line strong", token: "--line-strong", className: "bg-line-strong" },
  { name: "active bg", token: "--status-active-bg", className: "bg-status-active-bg" },
  { name: "active text", token: "--status-active-text", className: "bg-status-active-text" },
  { name: "waiting bg", token: "--status-waiting-bg", className: "bg-status-waiting-bg" },
  { name: "waiting text", token: "--status-waiting-text", className: "bg-status-waiting-text" },
  { name: "urgent bg", token: "--status-urgent-bg", className: "bg-status-urgent-bg" },
  { name: "urgent text", token: "--status-urgent-text", className: "bg-status-urgent-text" },
  { name: "done bg", token: "--status-done-bg", className: "bg-status-done-bg" },
  { name: "done text", token: "--status-done-text", className: "bg-status-done-text" },
  { name: "alert bg", token: "--status-alert-bg", className: "bg-status-alert-bg" },
  { name: "alert text", token: "--status-alert-text", className: "bg-status-alert-text" },
  { name: "inverse", token: "--inverse", className: "bg-inverse" },
  { name: "inverse raised", token: "--inverse-raised", className: "bg-inverse-raised" },
  { name: "on inverse", token: "--on-inverse", className: "bg-on-inverse" },
  { name: "on inverse body", token: "--on-inverse-body", className: "bg-on-inverse-body" },
  { name: "on inverse accent", token: "--on-inverse-accent", className: "bg-on-inverse-accent" },
  { name: "on inverse line", token: "--on-inverse-line", className: "bg-on-inverse-line" },
  { name: "chart-1", token: "--chart-1", className: "bg-chart-1" },
  { name: "chart-2", token: "--chart-2", className: "bg-chart-2" },
  { name: "chart-3", token: "--chart-3", className: "bg-chart-3" },
  { name: "chart-4", token: "--chart-4", className: "bg-chart-4" },
  { name: "chart-5", token: "--chart-5", className: "bg-chart-5" },
];

export function Swatches() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {SWATCHES.map((s) => (
        <div key={s.name} className="overflow-hidden rounded-lg border bg-card shadow-xs">
          <div className={`h-14 border-b ${s.className}`} />
          <div className="p-2">
            <p className="text-xs font-medium">{s.name}</p>
            <p className="font-mono text-[11px] text-muted-foreground">{s.token}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function TypeScale() {
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-3 rounded-xl border bg-card p-5 shadow-sm">
        <Badge variant="secondary">Inter · font-sans</Badge>
        <p className="text-xs text-muted-foreground">UI text</p>
        <p className="text-4xl font-bold">Heading 36</p>
        <p className="text-2xl font-semibold">Heading 24</p>
        <p className="text-lg font-medium">Heading 18</p>
        <p className="text-base">Body 16: Patient reports fever for three days with body ache.</p>
        <p className="text-sm text-muted-foreground">Small 14: last seen 12 Nov 2026</p>
        <p className="text-xs text-muted-foreground">Caption 12</p>
      </div>
      <div className="space-y-3 rounded-xl border bg-card p-5 shadow-sm">
        <Badge variant="secondary">Newsreader · font-display</Badge>
        <p className="text-xs text-muted-foreground">Display headlines</p>
        <p className="font-display text-7xl leading-none">Calm care</p>
        <p className="font-display text-5xl leading-none">Calm care</p>
        <p className="font-display text-3xl italic">Structured, unhurried</p>
        <p className="font-display text-xl">Clinical notes that read well</p>
      </div>
      <div className="space-y-3 rounded-xl border bg-card p-5 shadow-sm">
        <Badge variant="secondary">JetBrains Mono · font-mono</Badge>
        <p className="text-xs text-muted-foreground">IDs and vitals</p>
        <p className="font-mono text-3xl font-medium">PCT-2026-0042</p>
        <p className="font-mono text-xl">BP 120/80 · SpO₂ 98%</p>
        <p className="font-mono text-sm text-muted-foreground">0123456789 · 36.8 °C</p>
        <p className="font-mono text-sm">BMI 22.9 · pulse 76 /min</p>
      </div>
    </div>
  );
}
