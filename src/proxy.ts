import { NextRequest, NextResponse } from "next/server";

// This cookie can restrict routing only. Vendor data requires a valid server session.
export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (
    !req.cookies.has("aries-vendor-session") ||
    path === "/vendor" ||
    path === "/vendor/login" ||
    path === "/api/agreements/vendors"
  )
    return NextResponse.next();

  if (path.startsWith("/api/") || !["GET", "HEAD"].includes(req.method)) {
    return NextResponse.json(
      { message: "Company access denied" },
      { status: 403 },
    );
  }
  return NextResponse.redirect(new URL("/vendor", req.url));
}

export const config = {
  matcher: ["/((?!_next/static/|_next/image|favicon.ico).*)"],
};
