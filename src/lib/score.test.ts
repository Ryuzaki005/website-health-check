import { describe, it, expect } from "vitest";
import { computeScore } from "./score";
import { extractResources, extractCssUrls, summarize, filesFromPageSpeed } from "./weight";
import { allowRequest } from "./rateLimit";
import type { CheckResult } from "./types";

const r = (id: string, status: CheckResult["status"]): CheckResult => ({ id, status, category: "headers", title: id, message: "" });

describe("computeScore", () => {
  it("gives 100 and A when everything passes", () => {
    expect(computeScore([r("hsts", "pass"), r("csp", "pass")])).toEqual({ score: 100, grade: "A" });
  });
  it("costs more for a severe failure than for a warning", () => {
    expect(computeScore([r("https", "fail")]).score).toBe(75);
    expect(computeScore([r("csp", "warn")]).score).toBe(96);
  });
  it("never goes below 0", () => {
    expect(computeScore(Array(10).fill(r("https", "fail")))).toEqual({ score: 0, grade: "F" });
  });
});

describe("weight", () => {
  it("finds the files a page lists, resolving relative addresses", () => {
    const html = '<script src="/app.js"></script><link rel="stylesheet" href="style.css"><img src="data:x"><img data-src="https://cdn.com/a.jpg" src="placeholder.gif"><link rel="preload" as="font" href="/f.woff2">';
    expect(extractResources(html, "https://site.com/shop/")).toEqual([
      { url: "https://site.com/app.js", type: "script" },
      { url: "https://site.com/shop/style.css", type: "css" },
      { url: "https://site.com/f.woff2", type: "font" },
      { url: "https://cdn.com/a.jpg", type: "image" },
    ]);
  });
  it("finds fonts and images inside a stylesheet", () => {
    expect(extractCssUrls("a{background:url('/bg.png')} @font-face{src:url(f.woff2?v=1)}", "https://s.com/css/x.css")).toEqual([
      { url: "https://s.com/bg.png", type: "image" },
      { url: "https://s.com/css/f.woff2?v=1", type: "font" },
    ]);
  });
  it("adds up the bytes per kind of file", () => {
    const w = summarize([{ url: "a", bytes: 100, type: "html" }, { url: "b", bytes: 900, type: "image" }], "measured", false, null);
    expect(w.totalBytes).toBe(1000);
    expect(w.byType.image).toBe(900);
    expect(w.largestFiles[0].url).toBe("b");
  });
});

describe("rate limit", () => {
  it("refuses the 6th scan in a minute from the same visitor", () => {
    const ip = "test-" + Math.random();
    for (let i = 0; i < 5; i++) expect(allowRequest(ip)).toBe(true);
    expect(allowRequest(ip)).toBe(false);
  });
});

describe("filesFromPageSpeed", () => {
  it("reads the compressed size Lighthouse calls transferSize", () => {
    const files = filesFromPageSpeed([
      { url: "https://site.com/", transferSize: 1200, resourceType: "Document" },
      { url: "https://site.com/app.js", transferSize: 50000, resourceType: "Script" },
      { url: "https://site.com/x", resourceType: "Fetch" },
    ]);
    expect(files).toEqual([
      { url: "https://site.com/", bytes: 1200, type: "html" },
      { url: "https://site.com/app.js", bytes: 50000, type: "script" },
      { url: "https://site.com/x", bytes: 0, type: "other" },
    ]);
    expect(summarize(files, "pagespeed", false, null).totalBytes).toBe(51200);
  });
});
