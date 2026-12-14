// CHECK 4 — Information leaks: does the site tell attackers which software
// (and which version) it runs? Old versions have public, known attacks.

import type { CheckResult } from "../types";

type Headers = Record<string, string | string[] | undefined>;

export function analyzeDisclosure(headers: Headers, html: string): CheckResult[] {
  const leaks: string[] = [];

  // BLOCK A — Server software with a version number, e.g. "Apache/2.4.29".
  const server = String(headers["server"] ?? "");
  if (/\d/.test(server)) leaks.push(`server "${server}"`);

  // BLOCK B — Headers that name the programming language or framework.
  for (const name of ["x-powered-by", "x-aspnet-version", "x-aspnetmvc-version", "x-generator"]) {
    const value = headers[name];
    if (value) leaks.push(`${name} "${Array.isArray(value) ? value[0] : value}"`);
  }

  // BLOCK C — The CMS version written in the page, e.g. <meta name="generator" content="WordPress 6.2">.
  const generator = /<meta[^>]+name=["']generator["'][^>]*content=["']([^"']+)["']/i.exec(html)
    ?? /<meta[^>]+content=["']([^"']+)["'][^>]*name=["']generator["']/i.exec(html);
  if (generator && /\d/.test(generator[1])) leaks.push(`page generator "${generator[1]}"`);

  // BLOCK D — One result that lists everything found.
  return [
    leaks.length === 0
      ? { id: "disclosure", category: "disclosure", status: "pass", title: "Software versions", message: "Your site does not publish which software versions it runs." }
      : {
          id: "disclosure", category: "disclosure", status: "warn", title: "Software versions",
          message: `Your site tells everyone which software it runs: ${leaks.join(", ")}. Attackers use this to find sites running versions with known flaws. Keep the software updated, and hide the versions.`,
          fix: "Remove or shorten these headers in your server settings (e.g. ServerTokens Prod in Apache, server_tokens off in Nginx), and remove the generator tag.",
        },
  ];
}
