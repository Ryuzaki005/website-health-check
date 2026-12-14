// STEP — Turn the list of results into one score out of 100 and a letter.

import type { CheckResult, ScanReport } from "./types";

// BLOCK A — How many points each problem costs. Some failures matter more.
const SEVERE = new Set(["https", "certificate", "mixed-content", "forms"]);

export function computeScore(results: CheckResult[]): { score: number; grade: ScanReport["grade"] } {
  let score = 100;
  for (const r of results) {
    if (r.status === "fail") score -= SEVERE.has(r.id) ? 25 : 10;
    if (r.status === "warn") score -= 4;
  }
  score = Math.max(0, score);

  // BLOCK B — The letter, like a school grade.
  const grade = score >= 90 ? "A" : score >= 75 ? "B" : score >= 60 ? "C" : score >= 40 ? "D" : "F";
  return { score, grade };
}
