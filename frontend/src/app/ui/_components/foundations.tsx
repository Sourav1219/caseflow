import { Badge } from "@/components/ui/badge";

/** Theme variables as Tailwind classes, so swatches follow the active theme (light/dark). */
const SWATCHES: { name: string; token: string; className: string }[] = [
  { name: "background", token: "--background", className: "bg-background" },
  { name: "foreground", token: "--foreground", className: "bg-foreground" },
  { name: "surface", token: "--surface", className: "bg-surface" },
  { name: "card", token: "--card", className: "bg-card" },
  { name: "primary", token: "--primary", className: "bg-primary" },
  { name: "accent (soft)", token: "--accent", className: "bg-accent" },
  { name: "glow", token: "--glow", className: "bg-glow" },
  { name: "alert", token: "--alert", className: "bg-alert" },
  { name: "success", token: "--success", className: "bg-success" },
  { name: "warning", token: "--warning", className: "bg-warning" },
  { name: "muted", token: "--muted", className: "bg-muted" },
  { name: "border", token: "--border", className: "bg-border" },
  { name: "ring", token: "--ring", className: "bg-ring" },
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
        <Badge variant="secondary">Plus Jakarta Sans · font-sans</Badge>
        <p className="text-xs text-muted-foreground">UI text</p>
        <p className="text-4xl font-bold">Heading 36</p>
        <p className="text-2xl font-semibold">Heading 24</p>
        <p className="text-lg font-medium">Heading 18</p>
        <p className="text-base">Body 16: Patient reports fever for three days with body ache.</p>
        <p className="text-sm text-muted-foreground">Small 14: last seen 12 Nov 2026</p>
        <p className="text-xs text-muted-foreground">Caption 12</p>
      </div>
      <div className="space-y-3 rounded-xl border bg-card p-5 shadow-sm">
        <Badge variant="secondary">Instrument Serif · font-display</Badge>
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
