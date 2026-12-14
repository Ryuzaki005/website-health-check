import { describe, it, expect } from "vitest";
import { analyzeHttps } from "./https";
import { analyzeHeaders } from "./headers";
import { analyzeCertificate } from "./certificate";
import { analyzeDisclosure } from "./disclosure";
import { analyzeContent, findMixedContent, parseCookie } from "./content";
import { analyzeSpf, analyzeDmarc } from "./email";

const byId = (results: { id: string; status: string }[], id: string) => results.find((r) => r.id === id)?.status;

describe("https", () => {
  it("passes when https works and http redirects to it", () => {
    const r = analyzeHttps({ httpsWorks: true, httpStatus: 301, httpRedirectsTo: "https://example.com/" });
    expect(byId(r, "https")).toBe("pass");
    expect(byId(r, "http-redirect")).toBe("pass");
  });
  it("fails when http:// serves the page without redirecting", () => {
    expect(byId(analyzeHttps({ httpsWorks: true, httpStatus: 200, httpRedirectsTo: null }), "http-redirect")).toBe("fail");
  });
  it("fails when there is no https", () => {
    expect(byId(analyzeHttps({ httpsWorks: false, httpStatus: 200, httpRedirectsTo: null }), "https")).toBe("fail");
  });
});

describe("headers", () => {
  it("flags missing protections", () => {
    const r = analyzeHeaders({}, true);
    expect(byId(r, "hsts")).toBe("fail");
    expect(byId(r, "csp")).toBe("warn");
    expect(byId(r, "clickjacking")).toBe("warn");
    expect(byId(r, "nosniff")).toBe("warn");
  });
  it("accepts a well configured server", () => {
    const r = analyzeHeaders({
      "strict-transport-security": "max-age=31536000; includeSubDomains",
      "content-security-policy": "default-src 'self'; frame-ancestors 'self'",
      "x-content-type-options": "nosniff",
      "referrer-policy": "strict-origin-when-cross-origin",
      "permissions-policy": "camera=()",
    }, true);
    expect(r.every((x) => x.status === "pass")).toBe(true);
  });
  it("warns about a short HSTS and an unsafe CSP", () => {
    const r = analyzeHeaders({ "strict-transport-security": "max-age=300", "content-security-policy": "script-src 'self' 'unsafe-inline'" }, true);
    expect(byId(r, "hsts")).toBe("warn");
    expect(byId(r, "csp")).toBe("warn");
  });
});

describe("certificate", () => {
  const now = new Date("2026-12-14T00:00:00Z");
  it("passes a trusted certificate with time left", () => {
    const r = analyzeCertificate({ authorized: true, authorizationError: null, validTo: "Mar 1 00:00:00 2027 GMT", issuer: "Let's Encrypt", protocol: "TLSv1.3" }, now);
    expect(r.every((x) => x.status === "pass")).toBe(true);
  });
  it("explains an expired certificate in plain words", () => {
    const r = analyzeCertificate({ authorized: false, authorizationError: "CERT_HAS_EXPIRED", validTo: "Jan 1 00:00:00 2026 GMT", issuer: null, protocol: "TLSv1.2" }, now);
    expect(byId(r, "certificate")).toBe("fail");
    expect(r[0].message).toMatch(/expired/);
  });
  it("fails a certificate that expires within 14 days", () => {
    expect(byId(analyzeCertificate({ authorized: true, authorizationError: null, validTo: "Dec 20 00:00:00 2026 GMT", issuer: null, protocol: "TLSv1.3" }, now), "cert-expiry")).toBe("fail");
  });
});

describe("disclosure", () => {
  it("finds versions in headers and in the page", () => {
    const r = analyzeDisclosure({ server: "Apache/2.4.29 (Ubuntu)", "x-powered-by": "PHP/7.2" }, '<meta name="generator" content="WordPress 6.2.1">');
    expect(r[0].status).toBe("warn");
    expect(r[0].message).toMatch(/Apache\/2\.4\.29.*PHP\/7\.2.*WordPress 6\.2\.1/);
  });
  it("passes when nothing leaks", () => {
    expect(analyzeDisclosure({ server: "cloudflare" }, "<html></html>")[0].status).toBe("pass");
  });
});

describe("content", () => {
  it("separates dangerous and harmless mixed content", () => {
    const html = '<script src="http://a.com/x.js"></script><img src="http://a.com/i.png"><link rel="stylesheet" href="http://a.com/s.css"><link rel="canonical" href="http://a.com/">';
    expect(findMixedContent(html)).toEqual({ active: ["http://a.com/x.js", "http://a.com/s.css"], passive: ["http://a.com/i.png"] });
  });
  it("fails a form that posts to http://", () => {
    expect(byId(analyzeContent('<form action="http://a.com/login">', true, []), "forms")).toBe("fail");
  });
  it("reads cookie flags", () => {
    expect(parseCookie("sid=1; Path=/; Secure; HttpOnly; SameSite=Lax")).toEqual({ name: "sid", secure: true, httpOnly: true, sameSite: true });
    expect(byId(analyzeContent("", true, ["sid=1; Path=/"]), "cookies")).toBe("warn");
  });
});

describe("email", () => {
  it("fails a domain without SPF or DMARC", () => {
    expect(analyzeSpf([], "a.com").status).toBe("fail");
    expect(analyzeDmarc([], "a.com").status).toBe("fail");
  });
  it("grades SPF and DMARC policies", () => {
    expect(analyzeSpf(["v=spf1 include:_spf.google.com ~all"], "a.com").status).toBe("pass");
    expect(analyzeSpf(["v=spf1 +all"], "a.com").status).toBe("warn");
    expect(analyzeSpf(["v=spf1 -all", "v=spf1 ~all"], "a.com").status).toBe("fail");
    expect(analyzeDmarc(["v=DMARC1; p=none"], "a.com").status).toBe("warn");
    expect(analyzeDmarc(["v=DMARC1; p=reject"], "a.com").status).toBe("pass");
  });
});

describe("email lookup failure", () => {
  it("says 'not checked' instead of 'missing' when DNS could not be read", () => {
    expect(analyzeSpf(null, "a.com").status).toBe("info");
    expect(analyzeDmarc(null, "a.com").status).toBe("info");
  });
});
