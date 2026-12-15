// OUR OWN PROTECTIONS — the security headers this site sends about itself:
// the same ones its checker grades on other sites (lib/checks/headers.ts).
// Used by src/proxy.ts (the CSP, new for each page view) and next.config.ts (the fixed headers).

// BLOCK A — A fresh nonce for every page view: a random one-time value. Next.js copies it
// onto the scripts it writes into the page; a script injected by an attacker cannot know it.
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16)); // 128 random bits, as the CSP standard asks
  return btoa(String.fromCharCode(...bytes));
}

// BLOCK B — The Content-Security-Policy: what the page may load and run, one rule per line.
// Development only: Next.js dev tools need eval (error stacks) and inject inline styles.
export function buildCsp(nonce: string, isDev: boolean): string {
  return [
    "default-src 'self'", // by default, only files and requests to our own site
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`, // only scripts with the nonce, and the files they load
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`, // our stylesheet; no injected styles
    "img-src 'self' data:", // our icons, and the Lighthouse screenshot (a data: image)
    "font-src 'self'", // next/font serves the fonts from our own site
    "object-src 'none'", // no plugins (Flash, Java applets)
    "base-uri 'none'", // nobody can change where our relative links point
    "form-action 'self'", // forms can only send to our own site
    "frame-ancestors 'none'", // no website may show ours inside a frame (clickjacking)
  ].join("; ");
}

// BLOCK C — The headers that never change, sent with every response.
export const STATIC_SECURITY_HEADERS = [
  { key: "X-Frame-Options", value: "DENY" }, // frame-ancestors 'none' for older browsers
  { key: "X-Content-Type-Options", value: "nosniff" }, // browsers must not guess file types
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }, // other sites only learn our domain
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }, // features the app never uses
];
