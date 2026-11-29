/** Form-level error. Re-keyed by `attempt` so each new failure shakes again. */
import { AlertTriangleIcon } from "lucide-react";

export function FormAlert({ message, attempt }: { message: string | null; attempt: number }) {
  return (
    <div role="alert">
      {message ? (
        <p
          key={attempt}
          className="flex animate-shake items-start gap-2 rounded-md bg-alert px-3.5 py-3 text-sm text-alert-foreground"
        >
          <AlertTriangleIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          {message}
        </p>
      ) : null}
    </div>
  );
}
