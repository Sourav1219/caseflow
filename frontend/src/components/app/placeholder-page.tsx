import type { ReactNode } from "react";

/** Temporary page body used until a screen is built in its own phase. */
export function PlaceholderPage({
  title,
  description,
  phase,
  children,
}: {
  title: string;
  description: string;
  phase: string;
  children?: ReactNode;
}) {
  return (
    <section className="mx-auto flex max-w-2xl flex-col gap-3 py-16">
      <p className="font-mono text-xs tracking-wide text-muted-foreground uppercase">{phase}</p>
      <h1 className="font-display text-4xl">{title}</h1>
      <p className="text-muted-foreground">{description}</p>
      {children}
    </section>
  );
}
