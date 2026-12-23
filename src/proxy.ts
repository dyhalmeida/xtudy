import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Optimistic check only: visitors without a session cookie go straight to the
 * sign-in page. Pages and server actions still verify the session themselves
 * through `requireSignedIn`, because a cookie can be stale or forged.
 */
export function proxy(request: NextRequest): NextResponse {
  if (getSessionCookie(request)) return NextResponse.next();

  return NextResponse.redirect(new URL("/entrar", request.url));
}

export const config = {
  // Everything is private except the sign-in page, the auth API and assets.
  matcher: [
    "/((?!entrar|api/auth|_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
