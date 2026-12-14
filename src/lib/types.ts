// The contract shared by the checks, the API routes and the screen.
// If you understand this file, you understand what the app produces.

// BLOCK A — The verdict of one check.
export type Status = "pass" | "warn" | "fail" | "info";

// BLOCK B — The families of checks (one file each in lib/checks/).
export type Category = "https" | "certificate" | "headers" | "disclosure" | "content" | "email";

// BLOCK C — One line of the report.
export interface CheckResult {
  id: string; // stable key, e.g. "hsts"
  category: Category;
  status: Status;
  title: string; // short label, e.g. "Strict-Transport-Security"
  // Plain-language explanation for a non-technical owner:
  // what we found, and what it means for their customers.
  message: string;
  fix?: string; // the line to add or the action to take
}

// BLOCK D — What one visit costs in mobile data.
export interface PageWeight {
  totalBytes: number; // compressed bytes that travel over the network
  htmlBytes: number;
  requests: number; // number of files counted, including the page itself
  byType: Record<ResourceType, number>; // bytes per kind of file
  largestFiles: { url: string; bytes: number; type: ResourceType }[]; // biggest first
  // "measured": we downloaded the page and the files it lists ourselves.
  // "pagespeed": Google PageSpeed Insights loaded the page in a real browser.
  method: "measured" | "pagespeed";
  partial: boolean; // true if we stopped early (time or file limit)
  loadTimeSeconds: number | null; // only with PageSpeed: time until the main content shows on a slow phone
}

export type ResourceType = "html" | "script" | "css" | "image" | "font" | "other";

// BLOCK E — The full security report sent to the screen.
export interface ScanReport {
  url: string; // the address we ended up on, after redirects
  scannedAt: string; // ISO date
  score: number; // 0 to 100
  grade: "A" | "B" | "C" | "D" | "F";
  results: CheckResult[];
}

// BLOCK F — The technical detail at the bottom of the report: a summary of
// a real Google Lighthouse run (through the PageSpeed Insights API).
export type LighthouseCategoryId = "performance" | "accessibility" | "best-practices" | "seo";

export interface LighthouseReport {
  strategy: "mobile" | "desktop"; // which device Lighthouse simulated
  categories: {
    id: LighthouseCategoryId;
    title: string; // e.g. "Accessibility"
    score: number | null; // 0 to 100, like the Lighthouse gauges
    issues: { id: string; title: string; displayValue?: string }[]; // failed audits, most important first
  }[];
  metrics: { id: string; title: string; displayValue: string; score: number | null }[]; // FCP, LCP, TBT, CLS, Speed Index
  consoleErrors: { source: string; description: string; url?: string }[]; // errors in the browser console
  screenshot: string | null; // image of the page as Lighthouse saw it (data: URI)
  lighthouseVersion: string;
  fetchedAt: string; // ISO date
}
