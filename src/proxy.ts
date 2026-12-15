// THE DOOR — runs before every page is rendered (Next.js "Proxy", formerly Middleware).
// It gives each page view a fresh nonce and the Content-Security-Policy that names it.

import { NextResponse, type NextRequest } from "next/server";
import { buildCsp, createNonce } from "@/lib/securityHeaders";

export function proxy(request: NextRequest) {
  // BLOCK A — A new nonce for this page view, and the policy that names it.
  const csp = buildCsp(createNonce(), process.env.NODE_ENV === "development");

  // BLOCK B — For Next.js: it reads the nonce in this request header and puts it on its own scripts.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });

  // BLOCK C — For the browser: run only the scripts that carry the nonce.
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

// BLOCK D — Only pages need it: not the API (JSON), not the built files, not link prefetches.
export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
