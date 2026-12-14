"use client";

import type { Category, CheckResult, PageWeight, ScanReport } from "@/lib/types";
import { ResultRow } from "./ResultRow";
import { WeightPanel } from "./WeightPanel";
import { LighthousePanel } from "./LighthousePanel";

// BLOCK A — The sections of the report, in the order an owner should read them.
const SECTIONS: { category: Category; title: string; intro: string }[] = [
  { category: "https", title: "Encryption", intro: "Is what visitors send and see protected on the network?" },
  { category: "certificate", title: "Certificate", intro: "The site's ID card for HTTPS." },
  { category: "content", title: "Page content", intro: "Unencrypted files, forms and cookies on the page we checked." },
  { category: "headers", title: "Browser protections", intro: "Instructions your server gives browsers to block common attacks." },
  { category: "email", title: "Email spoofing", intro: "Can someone send emails pretending to be you?" },
  { category: "disclosure", title: "Information leaks", intro: "Does the site tell attackers what software it runs?" },
];

const ORDER = { fail: 0, warn: 1, info: 2, pass: 3 };

interface Props {
  report: ScanReport;
  weight: PageWeight | null;
  weightError: string | null;
}

export function Report({ report, weight, weightError }: Props) {
  const host = new URL(report.url).hostname;
  const count = (s: CheckResult["status"]) => report.results.filter((r) => r.status === s).length;
  const gradeColour = report.grade === "A" || report.grade === "B" ? "text-pass border-pass" : report.grade === "C" ? "text-warn border-warn" : "text-fail border-fail";

  return (
    <article className="sheet border border-rule bg-sheet shadow-[0_1px_0_#d9d3c5,0_12px_40px_-24px_rgba(28,31,34,0.35)]">
      {/* BLOCK B — The header of the sheet: who was checked, when, the grade. */}
      <header className="grid gap-6 border-b-2 border-ink p-6 sm:grid-cols-[1fr_auto] sm:p-8">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-muted">Check-up report</p>
          <h2 className="mt-1 font-condensed text-2xl font-bold [overflow-wrap:anywhere] sm:text-4xl">{host}</h2>
          <p className="mt-2 font-mono text-xs text-muted">
            {report.url} · {new Date(report.scannedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
          </p>
          <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 font-mono text-sm">
            <span className="text-fail">{count("fail")} to fix</span>
            <span className="text-warn">{count("warn")} to watch</span>
            <span className="text-pass">{count("pass")} passed</span>
          </p>
        </div>
        <div className={`flex h-28 w-28 flex-col items-center justify-center border-2 ${gradeColour}`} aria-label={`Grade ${report.grade}, score ${report.score} out of 100`}>
          <span className="font-condensed text-6xl leading-none font-bold">{report.grade}</span>
          <span className="mt-1 font-mono text-xs">{report.score}/100</span>
        </div>
      </header>

      {/* BLOCK C — Data cost first: the number owners in West Africa feel most. */}
      <section className="border-b border-rule p-6 sm:p-8">
        <h3 className="font-condensed text-xl font-bold">Data cost for your visitors</h3>
        <p className="mt-1 mb-5 text-[15px] text-muted">Most of your visitors pay for every megabyte from a prepaid bundle.</p>
        <WeightPanel weight={weight} error={weightError} />
      </section>

      {/* BLOCK D — One section per family of checks, problems first. */}
      {SECTIONS.map(({ category, title, intro }) => {
        const results = report.results.filter((r) => r.category === category).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
        if (results.length === 0) return null;
        return (
          <section key={category} className="border-b border-rule px-6 pt-6 pb-2 sm:px-8">
            <h3 className="font-condensed text-xl font-bold">{title}</h3>
            <p className="text-[15px] text-muted">{intro}</p>
            <ul className="mt-2">
              {results.map((r) => <ResultRow key={r.id} result={r} />)}
            </ul>
          </section>
        );
      })}

      {/* BLOCK E — At the very bottom, folded: the Lighthouse detail for developers. */}
      <section className="border-t-2 border-ink p-6 sm:p-8">
        <LighthousePanel url={report.url} />
      </section>
    </article>
  );
}
