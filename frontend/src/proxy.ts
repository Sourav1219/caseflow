/**
 * Next.js 16 proxy (formerly middleware).
 *
 * Signed-in areas: without an access or refresh cookie, go to /login?next=… . This is only a cheap
 * first gate. The layouts verify the user with Django, and Django enforces every permission on
 * every API call.
 *
 * /api/*: passed through unchanged, but it must stay in the matcher. Requests that go through the
 * proxy get X-Forwarded-For filled in with the visitor's address before being forwarded to Django
 * (client-sent values are removed first, see instrumentation.ts).
 */
import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) return NextResponse.next();
  if (request.cookies.has("access") || request.cookies.has("refresh")) return NextResponse.next();

  const login = new URL("/login", request.url);
  login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: [
    "/api/:path*",
    "/doctor/:path*",
    "/reception/:path*",
    "/admin/:path*",
    "/portal/:path*",
    "/profile/:path*",
    "/change-password",
  ],
};
