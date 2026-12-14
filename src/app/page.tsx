"use client";

import { useState, type FormEvent } from "react";
import type { PageWeight, ScanReport } from "@/lib/types";
import { Report } from "@/components/Report";

// BLOCK A — The steps shown while the scan runs (the scan really does them all).
const STEPS = ["Opening the https:// and http:// versions", "Reading the certificate", "Reading the browser protections", "Looking at the page content and cookies", "Checking the domain's email records"];

type State =
  | { phase: "idle" }
  | { phase: "scanning" }
  | { phase: "error"; message: string }
  | { phase: "done"; report: ScanReport };

export default function Home() {
  const [address, setAddress] = useState("");
  const [state, setState] = useState<State>({ phase: "idle" });
  const [weight, setWeight] = useState<PageWeight | null>(null);
  const [weightError, setWeightError] = useState<string | null>(null);

  // BLOCK B — Send the address to our API; show the report, then the weight.
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!address.trim()) return;
    setState({ phase: "scanning" });
    setWeight(null);
    setWeightError(null);
    try {
      const res = await fetch("/api/scan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: address }) });
      const data = await res.json();
      if (!res.ok) return setState({ phase: "error", message: data.error ?? "Something went wrong." });
      setState({ phase: "done", report: data });

      // The weight takes longer: it arrives a few seconds after the report.
      const w = await fetch("/api/weight", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: data.url }) });
      const wData = await w.json();
      if (w.ok) setWeight(wData);
      else setWeightError(wData.error ?? "unknown error");
    } catch {
      setState((s) => (s.phase === "done" ? s : { phase: "error", message: "We could not reach our server. Check your connection." }));
      setWeightError("we could not reach our server");
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-10 sm:py-16">
      {/* BLOCK C — Title and the one field that matters. */}
      <header className="no-print">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-muted">Website Health Check</p>
        <h1 className="mt-3 max-w-2xl font-condensed text-4xl leading-tight font-bold sm:text-5xl">
          A check-up for your website: is it safe, and what does it cost your visitors in data?
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-muted">Paste an address. In about ten seconds you get a report in plain language, with the exact fix for each problem.</p>

        <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="address" className="sr-only">Website address</label>
          <input
            id="address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="yourbusiness.com"
            inputMode="url"
            autoComplete="url"
            autoCapitalize="none"
            spellCheck={false}
            className="flex-1 border-2 border-ink bg-sheet px-4 py-3 font-mono text-lg outline-none placeholder:text-muted/60 focus:border-pass"
          />
          <button type="submit" disabled={state.phase === "scanning"} className="bg-ink px-6 py-3 font-condensed text-lg font-bold text-sheet hover:bg-pass disabled:opacity-60">
            {state.phase === "scanning" ? "Checking…" : "Run the check-up"}
          </button>
        </form>
      </header>

      {/* BLOCK D — Each phase: working, error, or the report. */}
      <div className="mt-10">
        {state.phase === "scanning" && (
          <ol className="space-y-2 font-mono text-sm text-muted" aria-live="polite">
            {STEPS.map((s, i) => (
              <li key={s} className="pulse-line" style={{ animationDelay: `${i * 0.2}s` }}>— {s}</li>
            ))}
          </ol>
        )}
        {state.phase === "error" && <p role="alert" className="border-l-4 border-fail bg-sheet px-4 py-3 text-fail">{state.message}</p>}
        {state.phase === "done" && (
          <>
            <div className="no-print mb-4 flex justify-end">
              <button type="button" onClick={() => window.print()} className="border border-ink px-3 py-1.5 font-mono text-sm hover:bg-ink hover:text-sheet">
                Save as PDF
              </button>
            </div>
            <Report report={state.report} weight={weight} weightError={weightError} />
          </>
        )}
      </div>

      {/* BLOCK E — What the tool does and does not do. */}
      <footer className="no-print mt-16 grid gap-6 border-t border-rule pt-6 text-sm text-muted sm:grid-cols-2">
        <p>
          <strong className="text-ink">Passive checks only.</strong> We read what any browser receives from your public homepage, plus your public DNS records. We do not scan ports, guess passwords or test for vulnerabilities: that is a penetration test and needs the owner&apos;s written permission.
        </p>
        <p>
          <strong className="text-ink">Why data cost?</strong> In West Africa most people browse on prepaid mobile data. A 5 MB homepage costs every visitor real money, and many leave before it loads. The weight shown is what one first visit downloads.
        </p>
      </footer>
    </main>
  );
}
