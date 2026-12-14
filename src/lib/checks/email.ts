// CHECK 6 — Email spoofing: can anyone send emails "from" your domain?
// SPF lists the servers allowed to send your emails; DMARC tells inboxes
// what to do with fakes. Both are public DNS records.

import type { CheckResult } from "../types";

// BLOCK A — Read the TXT records of a name with "DNS over HTTPS" (Cloudflare's
// public resolver). Returns null if the lookup itself failed: then we say
// "could not check" instead of wrongly saying "missing".
async function txt(name: string): Promise<string[] | null> {
  try {
    const res = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=TXT`, {
      headers: { accept: "application/dns-json" },
      signal: AbortSignal.timeout(4000),
    });
    const data = await res.json();
    if (data.Status !== 0 && data.Status !== 3) return null; // 3 = the name does not exist: that is an answer
    return (data.Answer ?? [])
      .filter((a: { type: number }) => a.type === 16) // 16 = TXT
      .map((a: { data: string }) => a.data.replace(/"\s*"/g, "").replace(/^"|"$/g, "")); // long records come in quoted pieces
  } catch {
    return null;
  }
}

export async function lookupEmailRecords(domain: string) {
  const [root, dmarc] = await Promise.all([txt(domain), txt(`_dmarc.${domain}`)]);
  return {
    spf: root && root.filter((r) => /^v=spf1/i.test(r)),
    dmarc: dmarc && dmarc.filter((r) => /^v=DMARC1/i.test(r)),
  };
}

const UNKNOWN = "We could not read your domain's DNS records just now, so this was not checked.";

// BLOCK B — Judge the SPF record.
export function analyzeSpf(records: string[] | null, domain: string): CheckResult {
  const base = { id: "spf", category: "email", title: "SPF (email senders)" } as const;
  if (records === null) return { ...base, status: "info", message: UNKNOWN };
  if (records.length === 0) {
    return { ...base, status: "fail", message: `${domain} has no SPF record. Anyone can send emails pretending to be you (for example fake invoices to your customers), and your real emails are more likely to land in spam.`, fix: "Add a TXT record listing your email provider, e.g. v=spf1 include:_spf.google.com ~all" };
  }
  if (records.length > 1) {
    return { ...base, status: "fail", message: `${domain} has ${records.length} SPF records. Only one is allowed, so inboxes ignore them all.`, fix: "Merge them into a single v=spf1 record." };
  }
  if (/[+?]all\b/i.test(records[0]) || !/all\b/i.test(records[0])) {
    return { ...base, status: "warn", message: "Your SPF record does not tell inboxes to reject other senders, so it offers little protection.", fix: "End the record with ~all (or -all once you are sure the list is complete)." };
  }
  return { ...base, status: "pass", message: "An SPF record lists the servers allowed to send emails for your domain." };
}

// BLOCK C — Judge the DMARC record.
export function analyzeDmarc(records: string[] | null, domain: string): CheckResult {
  const base = { id: "dmarc", category: "email", title: "DMARC (fake email policy)" } as const;
  if (records === null) return { ...base, status: "info", message: UNKNOWN };
  if (records.length === 0) {
    return { ...base, status: "fail", message: `${domain} has no DMARC record. Inboxes do not know what to do with emails that fake your address, so most let them through.`, fix: `Add a TXT record at _dmarc.${domain}: v=DMARC1; p=quarantine; rua=mailto:you@${domain}` };
  }
  const policy = /\bp=(\w+)/i.exec(records[0])?.[1]?.toLowerCase();
  if (policy === "none") {
    return { ...base, status: "warn", message: "DMARC is in observation mode (p=none): fake emails are reported but still delivered.", fix: "Once reports look clean, switch to p=quarantine, then p=reject." };
  }
  return { ...base, status: "pass", message: `DMARC tells inboxes to ${policy === "reject" ? "reject" : "send to spam"} emails that fake your domain.` };
}
