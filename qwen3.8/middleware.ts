import { NextResponse, type NextRequest } from "next/server";

// Middleware is a guard, not the control: it keeps unauthenticated users out of the agent and
// admin areas early (fast redirect, no server round-trip). The real authorization is Row-Level
// Security on every query in lib/db — a request that slips past this still cannot read or write a
// row it is not allowed to. So this checks only "is there a session", not "am I the right role".
//
// A Supabase session cookie is named `sb-<ref>-auth-token`. We match on the `sb-` prefix so the
// check does not depend on the project ref, and so a missing session is the only thing that
// blocks — role correctness is enforced downstream by RLS.
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  // The login pages must stay open, or they redirect to themselves.
  if (pathname === "/agent/login" || pathname === "/admin/login") return NextResponse.next();
  const isProtected = pathname.startsWith("/agent") || pathname.startsWith("/admin");
  if (!isProtected) return NextResponse.next();

  const hasSession = Object.keys(req.cookies.getStore() ?? {}).some((n) => n.startsWith("sb-") || n === "session");
  if (hasSession) return NextResponse.next();

  const login = new URL(pathname.startsWith("/agent") ? "/agent/login" : "/admin/login", req.url);
  return NextResponse.redirect(login);
}

// Only the role areas are gated; the customer site, the public tracker, and the API webhooks stay
// open (the tracker is public by design; webhooks are authenticated by signature, not a cookie).
// The login pages are let through inside the function so they do not redirect to themselves.
export const config = {
  matcher: ["/agent/:path*", "/admin/:path*"]
};
