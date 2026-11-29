/**
 * Fade + 8 px rise (200 ms) for app pages. Used from template.tsx files, which Next.js remounts on
 * each navigation between sibling pages. CSS only; the global reduced-motion rule switches it off.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
