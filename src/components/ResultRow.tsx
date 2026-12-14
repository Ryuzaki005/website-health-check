"use client";

import { useState } from "react";
import type { CheckResult } from "@/lib/types";
import { StatusMark } from "./StatusMark";

// One line of the report: verdict, title, explanation, and the fix to copy.
export function ResultRow({ result }: { result: CheckResult }) {
  const [copied, setCopied] = useState(false);

  // BLOCK A — Copy the fix so the owner can send it to their web developer.
  async function copyFix() {
    if (!result.fix) return;
    await navigator.clipboard.writeText(result.fix);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-b border-rule py-4 last:border-b-0">
      <StatusMark status={result.status} />
      <div>
        <h4 className="font-condensed text-base font-medium">{result.title}</h4>
        <p className="mt-1 max-w-prose text-[15px] leading-relaxed text-muted">{result.message}</p>
        {result.fix && (
          <div className="mt-2 flex max-w-prose items-start gap-2">
            <code className="flex-1 break-all border-l-2 border-ink/30 bg-paper px-3 py-2 font-mono text-[13px]">{result.fix}</code>
            <button type="button" onClick={copyFix} className="no-print shrink-0 border border-rule px-2 py-1.5 font-mono text-xs hover:border-ink">
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
