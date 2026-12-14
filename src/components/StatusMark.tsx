import type { Status } from "@/lib/types";

// The coloured label at the start of each result line.
const STYLE: Record<Status, { label: string; className: string }> = {
  pass: { label: "PASS", className: "text-pass border-pass" },
  warn: { label: "WATCH", className: "text-warn border-warn" },
  fail: { label: "FIX", className: "text-fail border-fail bg-fail/5" },
  info: { label: "NOTE", className: "text-info border-info" },
};

export function StatusMark({ status }: { status: Status }) {
  const s = STYLE[status];
  return <span className={`inline-block h-fit w-16 shrink-0 self-start border px-1.5 py-0.5 text-center font-mono text-[11px] font-medium tracking-wider ${s.className}`}>{s.label}</span>;
}
