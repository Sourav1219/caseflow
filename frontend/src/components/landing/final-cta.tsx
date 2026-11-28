import Link from "next/link";

import { ArrowIcon } from "@/components/fx/animated-icons";
import { Button } from "@/components/ui/button";

/** Closing call to action on the dark inverse band (stays dark in both themes). */
export function FinalCta({
  title = "Ready to take a case?",
  body = "Log in with one of the demo accounts and walk a patient from the front desk to the prescription.",
  secondary = { href: "/about", label: "About the project" },
}: {
  title?: string;
  body?: string;
  secondary?: { href: string; label: string };
}) {
  return (
    <section aria-labelledby="cta-title" className="px-4 py-20 sm:px-6 md:py-28">
      <div className="mx-auto max-w-6xl rounded-lg border border-on-inverse-line bg-inverse px-6 py-14 text-center sm:px-12 md:py-20">
        <h2 id="cta-title" className="font-display text-4xl text-balance text-on-inverse md:text-6xl">
          {title}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-lg text-on-inverse-body">{body}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg" variant="inverse">
            <Link href="/login">
              Log in <ArrowIcon />
            </Link>
          </Button>
          <Button
            asChild
            size="lg"
            variant="ghost"
            className="border-on-inverse-line text-on-inverse hover:bg-inverse-raised hover:text-on-inverse"
          >
            <Link href={secondary.href}>{secondary.label}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
