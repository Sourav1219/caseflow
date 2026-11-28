import { AnimatedLink } from "@/components/fx/animated-link";

/**
 * Footer for the public pages. The "Animations: Skiper UI" credit is required by Skiper UI's
 * free-tier licence, so keep it visible.
 */
export function SiteFooter() {
  return (
    <footer className="border-t border-on-inverse-line bg-inverse text-on-inverse-body">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p>
          <span className="font-display text-lg text-on-inverse">CaseFlow</span> · A college project
        </p>
        <p>
          Animations:{" "}
          <AnimatedLink
            href="https://skiper-ui.com"
            external
            className="text-on-inverse hover:text-on-inverse"
          >
            Skiper UI
          </AnimatedLink>
        </p>
      </div>
    </footer>
  );
}
