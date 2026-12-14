import { describe, it, expect } from "vitest";
import { summarizeLighthouse } from "./lighthouse";

// A tiny fake answer with the same shape as Google's (the real one is ~1 MB).
const answer = {
  lighthouseResult: {
    lighthouseVersion: "12.0.0",
    fetchTime: "2026-12-14T10:00:00.000Z",
    audits: {
      "first-contentful-paint": { title: "First Contentful Paint", score: 0.42, displayValue: "3.1 s" },
      "largest-contentful-paint": { title: "Largest Contentful Paint", score: 0.2, displayValue: "6.8 s" },
      "unused-javascript": { title: "Reduce unused JavaScript", score: 0.3, scoreDisplayMode: "metricSavings", displayValue: "Est savings of 420 KiB" },
      "image-alt": { title: "Image elements do not have [alt] attributes", score: 0, scoreDisplayMode: "binary" },
      "color-contrast": { title: "Contrast is good", score: 1, scoreDisplayMode: "binary" },
      "aria-valid": { title: "Not used on this page", score: null, scoreDisplayMode: "notApplicable" },
      "errors-in-console": {
        title: "Browser errors were logged to the console",
        score: 0,
        details: { items: [{ source: "network", description: "Failed to load resource: 404", sourceLocation: { url: "https://site.com/logo.png" } }] },
      },
      "final-screenshot": { title: "Final Screenshot", score: null, details: { data: "data:image/jpeg;base64,AAAA" } },
    },
    categories: {
      performance: {
        title: "Performance",
        score: 0.37,
        auditRefs: [
          { id: "first-contentful-paint", weight: 10, group: "metrics" },
          { id: "largest-contentful-paint", weight: 25, group: "metrics" },
          { id: "unused-javascript", weight: 0 },
        ],
      },
      accessibility: {
        title: "Accessibility",
        score: 0.81,
        auditRefs: [
          { id: "color-contrast", weight: 7 },
          { id: "image-alt", weight: 10 },
          { id: "aria-valid", weight: 3 },
        ],
      },
    },
  },
};

describe("summarizeLighthouse", () => {
  const report = summarizeLighthouse(answer, "mobile");

  it("turns Lighthouse scores (0 to 1) into the 0 to 100 shown on the gauges", () => {
    expect(report.categories.map((c) => [c.id, c.score])).toEqual([
      ["performance", 37],
      ["accessibility", 81],
    ]);
  });

  it("lists only failed audits, not passed or not applicable ones", () => {
    const accessibility = report.categories.find((c) => c.id === "accessibility")!;
    expect(accessibility.issues).toEqual([{ id: "image-alt", title: "Image elements do not have [alt] attributes" }]);
  });

  it("does not list the speed measures as issues: they have their own block", () => {
    const performance = report.categories.find((c) => c.id === "performance")!;
    expect(performance.issues.map((i) => i.id)).toEqual(["unused-javascript"]);
    expect(report.metrics.map((m) => [m.id, m.displayValue])).toEqual([
      ["first-contentful-paint", "3.1 s"],
      ["largest-contentful-paint", "6.8 s"],
    ]);
  });

  it("keeps the console errors with the file that caused them", () => {
    expect(report.consoleErrors).toEqual([{ source: "network", description: "Failed to load resource: 404", url: "https://site.com/logo.png" }]);
  });

  it("keeps the screenshot, the version and the date", () => {
    expect(report.screenshot).toBe("data:image/jpeg;base64,AAAA");
    expect(report.lighthouseVersion).toBe("12.0.0");
    expect(report.strategy).toBe("mobile");
  });
});
