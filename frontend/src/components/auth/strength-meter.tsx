import { passwordStrength } from "@/lib/password-strength";
import { cn } from "@/lib/utils";

const FILL = [
  "",
  "bg-status-urgent-text",
  "bg-status-waiting-text",
  "bg-status-active-text",
  "bg-status-active-text",
];

/** Four segments plus a word, so strength never relies on colour alone. */
export function StrengthMeter({ password, id }: { password: string; id: string }) {
  const { score, label } = passwordStrength(password);
  return (
    <div id={id} className="space-y-1.5">
      <div aria-hidden className="grid grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((step) => (
          <span key={step} className="h-1.5 overflow-hidden rounded-pill bg-line">
            <span
              className={cn(
                "block h-full origin-left rounded-pill transition-transform duration-300 motion-reduce:transition-none",
                FILL[score],
                step <= score ? "scale-x-100" : "scale-x-0",
              )}
            />
          </span>
        ))}
      </div>
      <p aria-live="polite" className="text-xs text-ink-muted">
        {label ? `Strength: ${label}` : "At least 8 characters. Mix letters, numbers and symbols."}
      </p>
    </div>
  );
}
