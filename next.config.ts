import type { NextConfig } from "next";
import { STATIC_SECURITY_HEADERS } from "./src/lib/securityHeaders";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

  // BLOCK A — Do not announce "X-Powered-By: Next.js": our own checker flags it as an information leak.
  poweredByHeader: false,

  // BLOCK B — The fixed security headers, on every response (pages and API).
  // The CSP is not here: it changes for every page view (src/proxy.ts).
  async headers() {
    return [{ source: "/(.*)", headers: STATIC_SECURITY_HEADERS }];
  },
};

export default nextConfig;
