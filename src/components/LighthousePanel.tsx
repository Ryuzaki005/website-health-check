"use client";

import { useState } from "react";
import type { LighthouseReport } from "@/lib/types";

type Strategy = LighthouseReport["strategy"];

// Lighthouse's own colour lines: 90+ good, 50 to 89 needs work, below 50 poor.
const tone = (score: number | null) => (score === null ? "text-muted border-rule" : score >= 90 ? "text-pass border-pass" : score >= 50 ? "text-warn border-warn" : "text-fail border-fail");

// The technical detail at the bottom of the report. Folded by default:
// it only runs Lighthouse when the visitor opens it.
export function LighthousePanel({ url }: { url: string }) {
  // BLOCK A — One result per device, kept so switching back is instant.
  const [strategy, setStrategy] = useState<Strategy>("mobile");
  const [results, setResults] = useState<Partial<Record<Strategy, LighthouseReport>>>({});
  const [errors, setErrors] = useState<Partial<Record<Strategy, string>>>({});
  const [loading, setLoading] = useState<Strategy | null>(null);

  // BLOCK B — Ask our API for a run, only if we do not have it yet.
  async function load(next: Strategy) {
    setStrategy(next);
    if (results[next] || loading) return;
    setLoading(next);
    setErrors((e) => ({ ...e, [next]: undefined }));
    try {
      const res = await fetch("/api/lighthouse", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, strategy: next }) });
      const data = await res.json();
      if (res.ok) setResults((r) => ({ ...r, [next]: data }));
      else setErrors((e) => ({ ...e, [next]: data.error ?? "unknown error" }));
    } catch {
      setErrors((e) => ({ ...e, [next]: "we could not reach our server" }));
    } finally {
      setLoading(null);
    }
  }

  const report = results[strategy];
  const error = errors[strategy];

  return (
    <details className="group" onToggle={(e) => (e.currentTarget.open ? load(strategy) : undefined)}>
      {/* BLOCK C — The folded title line. */}
      <summary className="cursor-pointer list-none font-condensed text-xl font-bold">
        <span className="mr-2 inline-block transition-transform group-open:rotate-90">›</span>
        Technical details (Lighthouse)
        <span className="mt-1 block font-sans text-[15px] font-normal text-muted">Speed, accessibility, best practices, SEO and console errors, measured by Google Lighthouse. For your developer.</span>
      </summary>

      <div className="mt-5">
        {/* BLOCK D — Mobile or desktop. */}
        <div className="flex gap-2 font-mono text-xs uppercase tracking-wider" role="group" aria-label="Device">
          {(["mobile", "desktop"] as Strategy[]).map((s) => (
            <button key={s} type="button" onClick={() => load(s)} aria-pressed={strategy === s} className={`border px-3 py-1.5 ${strategy === s ? "border-ink bg-ink text-sheet" : "border-rule text-muted hover:border-ink"}`}>
              {s}
            </button>
          ))}
        </div>

        {/* BLOCK E — Waiting, failure, or the results. */}
        {loading === strategy && <p className="pulse-line mt-5 font-mono text-sm text-muted">Google is loading the page in a {strategy} browser. This takes 15 to 40 seconds…</p>}
        {error && <p className="mt-5 text-[15px] text-muted">Lighthouse could not run: {error}</p>}

        {report && (
          <div className="mt-6 space-y-8">
            {/* E1 — The 4 Lighthouse scores. */}
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {report.categories.map((c) => (
                <li key={c.id} className="flex flex-col items-center text-center">
                  <span className={`flex h-16 w-16 items-center justify-center rounded-full border-2 font-condensed text-2xl font-bold ${tone(c.score)}`}>{c.score ?? "—"}</span>
                  <span className="mt-2 text-sm">{c.title}</span>
                </li>
              ))}
            </ul>

            {/* E2 — The speed measures. */}
            <div>
              <h4 className="font-condensed text-base font-medium">Speed measures ({report.strategy})</h4>
              <dl className="mt-2 grid gap-x-6 sm:grid-cols-2">
                {report.metrics.map((m) => (
                  <div key={m.id} className="flex justify-between gap-4 border-b border-dotted border-rule py-1.5 text-[15px]">
                    <dt>{m.title}</dt>
                    <dd className={`font-mono ${tone(m.score).split(" ")[0]}`}>{m.displayValue}</dd>
                  </div>
                ))}
              </dl>
            </div>

            {/* E3 — Console errors. */}
            <div>
              <h4 className="font-condensed text-base font-medium">Console errors</h4>
              {report.consoleErrors.length === 0 ? (
                <p className="mt-1 text-[15px] text-pass">No errors in the browser console.</p>
              ) : (
                <ul className="mt-2 space-y-1.5 font-mono text-[13px]">
                  {report.consoleErrors.map((c, i) => (
                    <li key={i} className="border-l-2 border-fail pl-2 [overflow-wrap:anywhere]">
                      <span className="text-muted">[{c.source}]</span> {c.description}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* E4 — What to improve, per category. */}
            <div>
              <h4 className="font-condensed text-base font-medium">What Lighthouse suggests improving</h4>
              {report.categories.map((c) =>
                c.issues.length === 0 ? null : (
                  <div key={c.id} className="mt-3">
                    <p className="font-mono text-xs uppercase tracking-wider text-muted">{c.title}</p>
                    <ul className="mt-1 space-y-1 text-[15px]">
                      {c.issues.map((i) => (
                        <li key={i.id} className="flex justify-between gap-4 border-b border-dotted border-rule pb-1">
                          <span>{i.title}</span>
                          {i.displayValue && <span className="shrink-0 font-mono text-[13px] text-muted">{i.displayValue}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                ),
              )}
            </div>

            {/* E5 — The screenshot, and an honest line about the source. */}
            {report.screenshot && (
              // eslint-disable-next-line @next/next/no-img-element -- a data: image from Lighthouse, not a file to optimise
              <img src={report.screenshot} alt={`The page as Lighthouse saw it on ${report.strategy}`} className="max-h-80 border border-rule" />
            )}
            <p className="text-[13px] text-muted">
              Google Lighthouse {report.lighthouseVersion}, run through PageSpeed Insights on {new Date(report.fetchedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}. Scores can change a few points from one run to the next.
            </p>
          </div>
        )}
      </div>
    </details>
  );
}
