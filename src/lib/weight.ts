// STEP — How heavy is one visit, in megabytes of mobile data?
//
// We download the page and every file it lists (scripts, styles, images,
// fonts), and count the compressed bytes that travel over the network,
// exactly what a visitor's data bundle pays for.

import { fetchFollow } from "./http";
import type { PageWeight, ResourceType } from "./types";

const MAX_FILES = 60;
const TIME_BUDGET_MS = 8000; // hosts often stop a function after 10 s
const PARALLEL = 6;

// BLOCK A — Find the files a page asks for, with their kind.
export function extractResources(html: string, pageUrl: string): { url: string; type: ResourceType }[] {
  const found = new Map<string, ResourceType>();
  const add = (raw: string | undefined, type: ResourceType) => {
    if (!raw || raw.startsWith("data:")) return;
    try {
      const url = new URL(raw.trim().replace(/&amp;/g, "&"), pageUrl);
      if ((url.protocol === "http:" || url.protocol === "https:") && !found.has(url.href)) found.set(url.href, type);
    } catch {
      /* not a valid address: skip it */
    }
  };
  for (const m of html.matchAll(/<script\b[^>]*\ssrc=["']([^"']+)["']/gi)) add(m[1], "script");
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const href = /\shref=["']([^"']+)["']/i.exec(tag)?.[1];
    if (/rel=["'][^"']*stylesheet/i.test(tag)) add(href, "css");
    else if (/rel=["'][^"']*(preload|modulepreload)/i.test(tag)) add(href, /as=["']font/i.test(tag) ? "font" : /as=["']image/i.test(tag) ? "image" : "script");
  }
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    // a lazy-loaded image keeps its real address in data-src
    const src = /\s(?:data-src|src)=["']([^"']+)["']/i.exec(m[0])?.[1];
    add(src, "image");
  }
  for (const m of html.matchAll(/<video\b[^>]*\sposter=["']([^"']+)["']/gi)) add(m[1], "image");
  return [...found].map(([url, type]) => ({ url, type }));
}

// BLOCK B — Files a stylesheet pulls in (fonts and background images).
export function extractCssUrls(css: string, cssUrl: string): { url: string; type: ResourceType }[] {
  const out: { url: string; type: ResourceType }[] = [];
  for (const m of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) {
    if (m[1].startsWith("data:")) continue;
    try {
      const url = new URL(m[1], cssUrl).href;
      out.push({ url, type: /\.(woff2?|ttf|otf|eot)(\?|#|$)/i.test(url) ? "font" : "image" });
    } catch {
      /* skip */
    }
  }
  return out;
}

// BLOCK C — Download everything, a few files at a time, within the time budget.
export async function measureWeight(pageUrl: string): Promise<PageWeight> {
  const started = Date.now();
  const page = await fetchFollow(pageUrl, { maxBytes: 5_000_000 });
  const html = (await fetchFollow(page.url, { decode: true, maxBytes: 5_000_000 })).body.toString("utf8");

  const files: { url: string; bytes: number; type: ResourceType }[] = [{ url: page.url, bytes: page.bytes, type: "html" }];
  const queue = extractResources(html, page.url);
  const seen = new Set(queue.map((q) => q.url));
  let partial = false;

  async function worker() {
    while (queue.length > 0) {
      if (Date.now() - started > TIME_BUDGET_MS || files.length >= MAX_FILES) {
        partial = queue.length > 0;
        return;
      }
      const item = queue.shift()!;
      try {
        const remaining = TIME_BUDGET_MS - (Date.now() - started);
        const res = await fetchFollow(item.url, { timeoutMs: Math.max(1000, Math.min(5000, remaining)), maxBytes: 15_000_000, decode: item.type === "css" });
        if (res.status >= 400) continue;
        // a decoded stylesheet: count the compressed size from the header if we have it
        const bytes = item.type === "css" ? Number(res.headers["content-length"] ?? res.bytes) || res.bytes : res.bytes;
        files.push({ url: item.url, bytes, type: item.type });
        if (item.type === "css") {
          for (const extra of extractCssUrls(res.body.toString("utf8"), item.url)) {
            if (!seen.has(extra.url)) {
              seen.add(extra.url);
              queue.push(extra);
            }
          }
        }
      } catch {
        /* a file that fails or is blocked is simply not counted */
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return summarize(files, "measured", partial, null);
}

// BLOCK D — Add it all up: total, per kind of file, biggest files first.
export function summarize(files: { url: string; bytes: number; type: ResourceType }[], method: PageWeight["method"], partial: boolean, loadTimeSeconds: number | null): PageWeight {
  const byType: Record<ResourceType, number> = { html: 0, script: 0, css: 0, image: 0, font: 0, other: 0 };
  for (const f of files) byType[f.type] += f.bytes;
  return {
    totalBytes: files.reduce((sum, f) => sum + f.bytes, 0),
    htmlBytes: byType.html,
    requests: files.length,
    byType,
    largestFiles: [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 5),
    method,
    partial,
    loadTimeSeconds,
  };
}

// BLOCK E — Optional: Google PageSpeed Insights loads the page in a real
// phone browser, so it also counts files added later by JavaScript.
// Only used when the server has a PSI_API_KEY (the free API needs one).
export async function pageSpeedWeight(pageUrl: string, apiKey: string): Promise<PageWeight> {
  const api = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  api.searchParams.set("url", pageUrl);
  api.searchParams.set("strategy", "mobile");
  api.searchParams.set("category", "performance");
  api.searchParams.set("key", apiKey);
  const res = await fetch(api, { signal: AbortSignal.timeout(50_000) });
  if (!res.ok) throw new Error(`PageSpeed Insights answered ${res.status}`);
  const data = await res.json();
  const audits = data.lighthouseResult.audits;
  const files = filesFromPageSpeed(audits["network-requests"]?.details?.items ?? []);
  const lcp = audits["largest-contentful-paint"]?.numericValue;
  return summarize(files, "pagespeed", false, typeof lcp === "number" ? Math.round(lcp / 100) / 10 : null);
}


// BLOCK F — Turn Lighthouse's list of network requests into our files.
// "transferSize" = bytes that really travelled (compressed): what the data bundle pays.
export function filesFromPageSpeed(items: { url: string; transferSize?: number; resourceType?: string }[]): { url: string; bytes: number; type: ResourceType }[] {
  const kind = (t = ""): ResourceType => ({ Document: "html", Script: "script", Stylesheet: "css", Image: "image", Font: "font" } as Record<string, ResourceType>)[t] ?? "other";
  return items.map((i) => ({ url: i.url, bytes: i.transferSize ?? 0, type: kind(i.resourceType) }));
}
