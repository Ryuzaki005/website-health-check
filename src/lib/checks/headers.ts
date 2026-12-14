// CHECK 2 — Security headers: instructions the server gives the browser
// to block common attacks (clickjacking, script injection, downgrade to http).

import type { CheckResult } from "../types";

type Headers = Record<string, string | string[] | undefined>;

const SIX_MONTHS = 15_552_000; // seconds

// BLOCK A — Read one header as text (servers can send some twice).
function get(headers: Headers, name: string): string | null {
  const value = headers[name];
  if (value === undefined) return null;
  return Array.isArray(value) ? value.join(", ") : value;
}

export function analyzeHeaders(headers: Headers, isHttps: boolean): CheckResult[] {
  const results: CheckResult[] = [];
  const csp = get(headers, "content-security-policy");

  // BLOCK B — HSTS: "always use HTTPS for this site, even if someone types http://".
  if (isHttps) {
    const hsts = get(headers, "strict-transport-security");
    const maxAge = Number(/max-age=(\d+)/i.exec(hsts ?? "")?.[1] ?? 0);
    results.push(
      !hsts
        ? { id: "hsts", category: "headers", status: "fail", title: "Strict-Transport-Security (HSTS)", message: "Browsers are not told to always use HTTPS. On public Wi-Fi, an attacker can push a visitor to an unencrypted version of your site.", fix: "Strict-Transport-Security: max-age=31536000; includeSubDomains" }
        : maxAge < SIX_MONTHS
          ? { id: "hsts", category: "headers", status: "warn", title: "Strict-Transport-Security (HSTS)", message: `HSTS is on, but only for ${Math.round(maxAge / 86400)} days. Six months or more is recommended.`, fix: "Strict-Transport-Security: max-age=31536000; includeSubDomains" }
          : { id: "hsts", category: "headers", status: "pass", title: "Strict-Transport-Security (HSTS)", message: "Browsers are told to always use HTTPS for your site." },
    );
  }

  // BLOCK C — CSP: a list of where scripts may come from. The strongest defence against injected scripts (XSS).
  if (!csp) {
    results.push({ id: "csp", category: "headers", status: "warn", title: "Content-Security-Policy", message: "There is no Content-Security-Policy. If an attacker manages to inject a script (for example through a comment form or a hacked plugin), the browser will run it.", fix: "Start with: Content-Security-Policy: default-src 'self'; then allow the outside services you use." });
  } else if (/script-src[^;]*'unsafe-inline'/i.test(csp) && !/'nonce-|'strict-dynamic'/i.test(csp)) {
    results.push({ id: "csp", category: "headers", status: "warn", title: "Content-Security-Policy", message: "A Content-Security-Policy exists but allows inline scripts ('unsafe-inline'), which removes most of its protection against injected scripts.", fix: "Replace 'unsafe-inline' in script-src with nonces or hashes." });
  } else {
    results.push({ id: "csp", category: "headers", status: "pass", title: "Content-Security-Policy", message: "A Content-Security-Policy limits where scripts can come from." });
  }

  // BLOCK D — Clickjacking: can another site show yours in an invisible frame and trick clicks?
  const xfo = get(headers, "x-frame-options");
  const frameAncestors = csp && /frame-ancestors/i.test(csp);
  results.push(
    frameAncestors || (xfo && /deny|sameorigin/i.test(xfo))
      ? { id: "clickjacking", category: "headers", status: "pass", title: "Clickjacking protection", message: "Other websites cannot display your pages inside a hidden frame." }
      : { id: "clickjacking", category: "headers", status: "warn", title: "Clickjacking protection", message: "Another website can load your pages inside an invisible frame and trick visitors into clicking buttons (\"clickjacking\").", fix: "X-Frame-Options: SAMEORIGIN (or frame-ancestors 'self' in your CSP)" },
  );

  // BLOCK E — Three smaller headers, each a one-line fix.
  const nosniff = /nosniff/i.test(get(headers, "x-content-type-options") ?? "");
  results.push(
    nosniff
      ? { id: "nosniff", category: "headers", status: "pass", title: "X-Content-Type-Options", message: "Browsers will not guess file types, which blocks a class of disguised-file attacks." }
      : { id: "nosniff", category: "headers", status: "warn", title: "X-Content-Type-Options", message: "Browsers may guess the type of a file, so an uploaded file disguised as an image could run as a script.", fix: "X-Content-Type-Options: nosniff" },
  );
  results.push(
    get(headers, "referrer-policy")
      ? { id: "referrer", category: "headers", status: "pass", title: "Referrer-Policy", message: "You control what other sites learn about the page a visitor came from." }
      : { id: "referrer", category: "headers", status: "info", title: "Referrer-Policy", message: "No Referrer-Policy is set. Modern browsers already use a safe default, but setting it makes the choice explicit.", fix: "Referrer-Policy: strict-origin-when-cross-origin" },
  );
  results.push(
    get(headers, "permissions-policy")
      ? { id: "permissions", category: "headers", status: "pass", title: "Permissions-Policy", message: "You limit which browser features (camera, microphone, location) your pages can use." }
      : { id: "permissions", category: "headers", status: "info", title: "Permissions-Policy", message: "No Permissions-Policy is set. If a third-party script is compromised, it could ask visitors for camera, microphone or location access.", fix: "Permissions-Policy: camera=(), microphone=(), geolocation=()" },
  );
  return results;
}
