// THE CONDUCTOR — runs every check for one address and builds the report.

import { normalizeUrl } from "./url";
import { fetchFollow, safeRequest, type SafeResponse } from "./http";
import { analyzeHttps } from "./checks/https";
import { analyzeHeaders } from "./checks/headers";
import { analyzeCertificate } from "./checks/certificate";
import { analyzeDisclosure } from "./checks/disclosure";
import { analyzeContent } from "./checks/content";
import { lookupEmailRecords, analyzeSpf, analyzeDmarc } from "./checks/email";
import { BlockedUrlError } from "./ssrf";
import { computeScore } from "./score";
import type { ScanReport } from "./types";

export class UnreachableError extends Error {}

export async function runScan(input: string): Promise<ScanReport> {
  // BLOCK A — Clean the address, and prepare its https:// and http:// versions.
  const start = new URL(normalizeUrl(input));
  const httpsUrl = new URL(start); httpsUrl.protocol = "https:";
  const httpUrl = new URL(start); httpUrl.protocol = "http:";
  const domain = start.hostname.replace(/^www\./, "");

  // BLOCK B — Ask the network everything at once (faster than one after the other).
  // A request that fails gives null. If the SSRF guard refused it, its reason is kept for BLOCK C.
  const refusals: BlockedUrlError[] = [];
  const failed = (err: unknown) => {
    if (err instanceof BlockedUrlError) refusals.push(err);
    return null;
  };
  const [httpsPage, httpProbe, email] = await Promise.all([
    fetchFollow(httpsUrl.toString(), { decode: true }).catch(failed),
    safeRequest(httpUrl.toString(), { method: "GET", maxBytes: 200_000 }).catch(failed),
    lookupEmailRecords(domain),
  ]);

  // BLOCK C — No https? Read the page over http so we can still check the content.
  let page: (SafeResponse & { redirects: string[] }) | null = httpsPage;
  if (!page) page = await fetchFollow(httpUrl.toString(), { decode: true }).catch(failed);
  // Still nothing. If the guard refused the address (for example a name that points to a
  // private network), say so plainly instead of "could not reach".
  if (!page && refusals.length > 0) throw refusals[0];
  if (!page) throw new UnreachableError("We could not reach this website. Check the address, or try again in a minute.");

  const isHttps = page.url.startsWith("https://");
  // https only "works" if it really ends on an https:// page (some sites redirect back to http)
  const httpsWorks = httpsPage !== null && httpsPage.url.startsWith("https://");
  const html = page.body.toString("utf8");
  const setCookie = page.headers["set-cookie"] ?? [];
  const location = httpProbe?.headers.location;

  // BLOCK D — Every check reads the facts and gives its verdicts.
  const results = [
    ...analyzeHttps({
      httpsWorks,
      httpStatus: httpProbe?.status ?? null,
      httpRedirectsTo: location ? new URL(location, httpUrl).toString() : null,
    }),
    ...analyzeCertificate(httpsWorks ? httpsPage!.tls : null),
    ...analyzeHeaders(page.headers, isHttps),
    ...analyzeContent(html, isHttps, setCookie),
    ...analyzeDisclosure(page.headers, html),
    analyzeSpf(email.spf, domain),
    analyzeDmarc(email.dmarc, domain),
  ];

  // BLOCK E — The final report.
  return { url: page.url, scannedAt: new Date().toISOString(), ...computeScore(results), results };
}
