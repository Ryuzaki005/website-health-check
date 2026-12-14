// STEP — The technical detail at the bottom of the report: Google Lighthouse.
//
// We do not run Lighthouse ourselves (it needs a full Chrome on the server).
// Google's PageSpeed Insights API runs it on Google's machines and sends back
// a very large JSON answer. This file asks for it and keeps only what the
// screen needs: 4 scores, 5 speed measures, the console errors, the
// failed audits and a screenshot.

import type { LighthouseCategoryId, LighthouseReport } from "./types";

const CATEGORIES: LighthouseCategoryId[] = ["performance", "accessibility", "best-practices", "seo"];
const METRICS = ["first-contentful-paint", "largest-contentful-paint", "total-blocking-time", "cumulative-layout-shift", "speed-index"];
const MAX_ISSUES = 8; // per category: the screen is a summary, not the full Lighthouse report
const MAX_CONSOLE_ERRORS = 10;

// The small part of the PageSpeed Insights answer that we read.
interface PsiAudit {
  title: string;
  score: number | null;
  scoreDisplayMode?: string;
  displayValue?: string;
  details?: { items?: Record<string, unknown>[]; data?: string };
}
interface PsiAnswer {
  lighthouseResult: {
    lighthouseVersion: string;
    fetchTime: string;
    audits: Record<string, PsiAudit>;
    categories: Record<string, { title: string; score: number | null; auditRefs: { id: string; weight: number; group?: string }[] }>;
  };
}

export class LighthouseUnavailableError extends Error {}

// BLOCK A — Ask Google to run Lighthouse on the page (takes 15 to 40 seconds).
export async function runLighthouse(pageUrl: string, strategy: LighthouseReport["strategy"], apiKey: string): Promise<LighthouseReport> {
  const api = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  api.searchParams.set("url", pageUrl);
  api.searchParams.set("strategy", strategy);
  for (const c of CATEGORIES) api.searchParams.append("category", c);
  api.searchParams.set("key", apiKey);

  const res = await fetch(api, { signal: AbortSignal.timeout(55_000) });
  if (res.status === 429) throw new LighthouseUnavailableError("Google's daily Lighthouse quota is used up. Please try again later.");
  if (!res.ok) throw new LighthouseUnavailableError(`Google could not run Lighthouse on this page (error ${res.status}).`);
  return summarizeLighthouse(await res.json(), strategy);
}

// BLOCK B — Keep only what the screen shows. A pure function: tested without Internet.
export function summarizeLighthouse(data: PsiAnswer, strategy: LighthouseReport["strategy"]): LighthouseReport {
  const { audits, categories, lighthouseVersion, fetchTime } = data.lighthouseResult;
  const toPercent = (score: number | null | undefined) => (typeof score === "number" ? Math.round(score * 100) : null);

  // B1 — One entry per category: its score and its failed audits.
  const summary = CATEGORIES.filter((id) => categories[id]).map((id) => {
    const category = categories[id];
    const issues = category.auditRefs
      // the speed measures have their own block (B2): do not list them twice
      .filter((ref) => ref.group !== "metrics")
      .map((ref) => ({ ref, audit: audits[ref.id] }))
      // a failed audit: it has a score, below Lighthouse's "good" line (0.9),
      // and it is a real test (not "not applicable", "manual" or "informative")
      .filter(({ audit }) => audit && typeof audit.score === "number" && audit.score < 0.9 && !["notApplicable", "manual", "informative"].includes(audit.scoreDisplayMode ?? ""))
      // the audits that weigh most on the score first, then the worst ones
      .sort((a, b) => b.ref.weight - a.ref.weight || (a.audit.score ?? 0) - (b.audit.score ?? 0))
      .slice(0, MAX_ISSUES)
      .map(({ ref, audit }) => ({ id: ref.id, title: audit.title, ...(audit.displayValue ? { displayValue: audit.displayValue } : {}) }));
    return { id, title: category.title, score: toPercent(category.score), issues };
  });

  // B2 — The 5 speed measures, as Lighthouse displays them ("2.4 s", "0.05").
  const metrics = METRICS.filter((id) => audits[id]).map((id) => ({
    id,
    title: audits[id].title,
    displayValue: audits[id].displayValue ?? "—",
    score: toPercent(audits[id].score),
  }));

  // B3 — The errors the page writes in the browser console.
  const consoleErrors = (audits["errors-in-console"]?.details?.items ?? []).slice(0, MAX_CONSOLE_ERRORS).map((item) => {
    const url = (item.sourceLocation as { url?: string } | undefined)?.url;
    return { source: String(item.source ?? "other"), description: String(item.description ?? ""), ...(url ? { url } : {}) };
  });

  // B4 — The picture of the page at the end of loading.
  const screenshot = audits["final-screenshot"]?.details?.data ?? null;

  return { strategy, categories: summary, metrics, consoleErrors, screenshot, lighthouseVersion, fetchedAt: fetchTime };
}
