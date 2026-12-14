import type { PageWeight, ResourceType } from "@/lib/types";
import { megabytes, visitsPerGigabyte, shortUrl } from "./format";

const LABELS: Record<ResourceType, string> = { html: "Page", script: "Scripts", css: "Styles", image: "Images", font: "Fonts", other: "Other" };
const SHADES: Record<ResourceType, string> = { html: "bg-ink", script: "bg-warn", css: "bg-info", image: "bg-pass", font: "bg-muted", other: "bg-rule" };

// What one visit costs in mobile data, and where the megabytes come from.
export function WeightPanel({ weight, error }: { weight: PageWeight | null; error: string | null }) {
  // BLOCK A — Still measuring, or the measure failed.
  if (error) return <p className="text-[15px] text-muted">The data cost could not be measured: {error}</p>;
  if (!weight) {
    return <p className="pulse-line font-mono text-sm text-muted">Downloading the page and its files to weigh them…</p>;
  }

  const types = (Object.keys(weight.byType) as ResourceType[]).filter((t) => weight.byType[t] > 0);
  const visits = visitsPerGigabyte(weight.totalBytes);

  return (
    <div>
      {/* BLOCK B — The two numbers an owner remembers. */}
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-muted">One visit (first time, mobile)</p>
          <p className="font-condensed text-5xl font-bold">{megabytes(weight.totalBytes)}</p>
        </div>
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-muted">Visits in a 1 GB data bundle</p>
          <p className="font-condensed text-5xl font-bold">{visits.toLocaleString("en")}</p>
        </div>
      </div>

      {/* BLOCK C — A bar split by kind of file. */}
      <div className="mt-6 flex h-3 w-full overflow-hidden border border-rule" role="img" aria-label="Share of the page weight by kind of file">
        {types.map((t) => (
          <div key={t} className={SHADES[t]} style={{ width: `${(weight.byType[t] / weight.totalBytes) * 100}%` }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs text-muted">
        {types.map((t) => (
          <li key={t} className="flex items-center gap-1.5">
            <span className={`inline-block h-2 w-2 ${SHADES[t]}`} /> {LABELS[t]} {megabytes(weight.byType[t])}
          </li>
        ))}
      </ul>

      {/* BLOCK D — The heaviest files: usually where the savings are. */}
      <h4 className="mt-6 font-condensed text-base font-medium">Heaviest files</h4>
      <ol className="mt-2 space-y-1 font-mono text-[13px]">
        {weight.largestFiles.map((f) => (
          <li key={f.url} className="flex justify-between gap-4 border-b border-dotted border-rule pb-1">
            <span className="truncate" title={f.url}>{shortUrl(f.url)}</span>
            <span className="shrink-0">{megabytes(f.bytes)}</span>
          </li>
        ))}
      </ol>

      {/* BLOCK E — Say honestly how this was measured. */}
      <p className="mt-4 text-[13px] leading-relaxed text-muted">
        {weight.method === "pagespeed"
          ? `Measured by Google PageSpeed Insights in a simulated phone browser${weight.loadTimeSeconds ? `; the main content appears after ${weight.loadTimeSeconds} s on a slow mobile connection` : ""}.`
          : `Measured by downloading the page and the ${weight.requests - 1} files it lists (compressed, as they travel). Files that JavaScript loads later are not counted, so the real cost can be higher.`}
        {weight.partial && " We stopped after our time limit, so this is a minimum."}
      </p>
    </div>
  );
}
