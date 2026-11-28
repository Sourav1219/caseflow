/**
 * FloatingInput: the label sits inside the field and floats up when the field is focused or filled.
 * Idea from Watermelon UI "floating-input" (https://ui.watermelon.sh); this version is CSS-only
 * (`:placeholder-shown`, no state), uses the Sage and paper input style, and keeps a real <label>.
 */
import { useId, type ComponentProps } from "react";

import { cn } from "@/lib/utils";

export interface FloatingInputProps extends Omit<ComponentProps<"input">, "placeholder"> {
  label: string;
  /** Optional hint shown under the field. */
  hint?: string;
  /** Classes for the <input> itself (className goes to the wrapper), e.g. "font-mono". */
  inputClassName?: string;
}

export function FloatingInput({ label, hint, id, className, inputClassName, ...props }: FloatingInputProps) {
  const auto = useId();
  const inputId = id ?? auto;
  const hintId = hint ? `${inputId}-hint` : undefined;

  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="relative">
        <input
          id={inputId}
          placeholder=" "
          aria-describedby={hintId}
          className={cn(
            "peer h-12 w-full rounded-md border border-line-strong bg-subtle px-3.5 pt-4 text-[15px] text-ink-heading transition-[background-color,border-color,box-shadow] duration-200 outline-none hover:border-ink-muted/45 focus:border-ring focus:bg-card focus:ring-3 focus:ring-ring/20 aria-invalid:border-destructive motion-reduce:transition-none",
            inputClassName,
          )}
          {...props}
        />
        <label
          htmlFor={inputId}
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[15px] text-ink-muted transition-all duration-200 ease-out peer-focus:top-3 peer-focus:text-xs peer-focus:text-ink-heading peer-[:not(:placeholder-shown)]:top-3 peer-[:not(:placeholder-shown)]:text-xs motion-reduce:transition-none"
        >
          {label}
        </label>
      </div>
      {hint && (
        <p id={hintId} className="text-xs text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
