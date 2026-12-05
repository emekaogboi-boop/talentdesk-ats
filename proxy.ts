import { NextResponse, type NextRequest } from "next/server";
import { isSameOrigin, isStateChanging } from "./lib/csrf";

// Every state-changing API call must come from this site. Cookies are SameSite=Lax as a second layer.
export function proxy(request: NextRequest) {
  if (isStateChanging(request.method) && !isSameOrigin(request)) {
    return NextResponse.json(
      { error: "Cross-site request blocked" },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }
  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
