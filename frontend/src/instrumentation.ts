/**
 * Runs once when the Next.js server starts. Next forwards /api/* to Django with whatever
 * X-Forwarded-For the client sent, and only fills in the real address when none was sent, so a
 * client could fake the IP that Django's audit log and login throttle record. This removes the
 * client's header before Next sees it (proxy.ts runs too late to tell the two apart).
 *
 * Skipped on Vercel (it overwrites the header itself). If you host Next behind your own reverse
 * proxy that sets X-Forwarded-For, set TRUST_FORWARDED_FOR=1.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.VERCEL || process.env.TRUST_FORWARDED_FOR) return;
  const { stripClientForwardedFor } = await import("./lib/server/strip-forwarded-for");
  stripClientForwardedFor();
}
