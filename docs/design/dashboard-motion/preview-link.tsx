// Preserve the dashboard links and their labels while routing clicks to the local preview dialog.
import { forwardRef, type ComponentPropsWithoutRef } from "react";

export default forwardRef<HTMLAnchorElement, ComponentPropsWithoutRef<"a">>(function PreviewLink(
  { href, onClick, ...props },
  ref,
) {
  return (
    <a
      {...props}
      href={href}
      ref={ref}
      onClick={(event) => {
        onClick?.(event);
        event.preventDefault();
        const label = event.currentTarget.textContent?.trim();
        window.dispatchEvent(new CustomEvent("preview-link", { detail: { label, href } }));
      }}
    />
  );
});
