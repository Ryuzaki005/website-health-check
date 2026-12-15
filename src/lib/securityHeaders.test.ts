import { describe, it, expect } from "vitest";
import { buildCsp, createNonce, STATIC_SECURITY_HEADERS } from "./securityHeaders";
import { analyzeHeaders } from "./checks/headers";

describe("our own security headers", () => {
  it("creates a new 128-bit nonce for every page view", () => {
    const nonce = createNonce();
    expect(nonce).toMatch(/^[A-Za-z0-9+/]{22}==$/); // 16 random bytes, in base64
    expect(createNonce()).not.toBe(nonce);
  });

  it("allows only scripts that carry the nonce, and no framing, in production", () => {
    const csp = buildCsp("abc123", false);
    expect(csp).toContain("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toMatch(/unsafe-inline|unsafe-eval/);
  });

  it("allows eval and inline styles in development only, for the Next.js dev tools", () => {
    const csp = buildCsp("abc123", true);
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
  });

  it("passes the app's own header check", () => {
    const headers: Record<string, string> = { "content-security-policy": buildCsp(createNonce(), false) };
    for (const { key, value } of STATIC_SECURITY_HEADERS) headers[key.toLowerCase()] = value;
    const verdicts = analyzeHeaders(headers, true).filter((r) => r.id !== "hsts"); // HSTS is sent by Netlify, not by the app
    expect(verdicts.filter((r) => r.status !== "pass").map((r) => r.id)).toEqual([]);
  });
});
