// CHECK 5 — The page content: unencrypted files inside a secure page,
// forms that send data unencrypted, and cookie settings.

import type { CheckResult } from "../types";

// BLOCK A — Find http:// files loaded by an https:// page ("mixed content").
// Scripts, styles and frames are dangerous (an attacker can change them); images less so.
export function findMixedContent(html: string): { active: string[]; passive: string[] } {
  const active = new Set<string>();
  const passive = new Set<string>();
  for (const m of html.matchAll(/<(script|iframe|img|audio|video|source|link)\b[^>]*?\s(?:src|href)=["'](http:\/\/[^"']+)["'][^>]*>/gi)) {
    const [tag, url] = [m[1].toLowerCase(), m[2]];
    if (tag === "link" && !/rel=["'][^"']*stylesheet/i.test(m[0])) continue; // only stylesheets load as resources
    (tag === "img" || tag === "audio" || tag === "video" || tag === "source" ? passive : active).add(url);
  }
  return { active: [...active], passive: [...passive] };
}

// BLOCK B — Read the flags of one cookie, e.g. "session=abc; Path=/; Secure; HttpOnly".
export function parseCookie(header: string) {
  const [pair, ...attrs] = header.split(";").map((p) => p.trim());
  const flags = attrs.map((a) => a.toLowerCase());
  return {
    name: pair.split("=")[0],
    secure: flags.includes("secure"),
    httpOnly: flags.includes("httponly"),
    sameSite: flags.some((f) => f.startsWith("samesite=")),
  };
}

export function analyzeContent(html: string, isHttps: boolean, setCookies: string[]): CheckResult[] {
  const results: CheckResult[] = [];

  // BLOCK C — Mixed content (only matters on an https page).
  if (isHttps) {
    const { active, passive } = findMixedContent(html);
    if (active.length > 0) {
      results.push({ id: "mixed-content", category: "content", status: "fail", title: "Mixed content", message: `Your secure page loads ${active.length} script or style file(s) over unencrypted http:// (for example ${active[0]}). Browsers block them, so parts of your site may break, and they can be modified in transit.`, fix: "Change these links to https://." });
    } else if (passive.length > 0) {
      results.push({ id: "mixed-content", category: "content", status: "warn", title: "Mixed content", message: `Your secure page loads ${passive.length} image or media file(s) over unencrypted http:// (for example ${passive[0]}). Browsers may show the page as not fully secure.`, fix: "Change these links to https://." });
    } else {
      results.push({ id: "mixed-content", category: "content", status: "pass", title: "Mixed content", message: "Every file on the page is loaded over HTTPS." });
    }
  }

  // BLOCK D — Forms that send what visitors type to an http:// address.
  const insecureForms = [...html.matchAll(/<form\b[^>]*action=["'](http:\/\/[^"']+)["']/gi)].map((m) => m[1]);
  if (insecureForms.length > 0) {
    results.push({ id: "forms", category: "content", status: "fail", title: "Forms", message: `A form on this page sends what visitors type to ${insecureForms[0]} without encryption. Names, phone numbers or passwords can be read on the network.`, fix: "Change the form's action to an https:// address." });
  }

  // BLOCK E — Cookies set by the page.
  if (setCookies.length > 0) {
    const cookies = setCookies.map(parseCookie);
    const missing = cookies.filter((c) => (isHttps && !c.secure) || !c.httpOnly || !c.sameSite);
    results.push(
      missing.length === 0
        ? { id: "cookies", category: "content", status: "pass", title: "Cookies", message: `The ${cookies.length} cookie(s) set by this page use the Secure, HttpOnly and SameSite protections.` }
        : {
            id: "cookies", category: "content", status: "warn", title: "Cookies",
            message: `${missing.length} of ${cookies.length} cookie(s) miss a protection: ${missing.slice(0, 3).map((c) => `${c.name} (${[isHttps && !c.secure && "Secure", !c.httpOnly && "HttpOnly", !c.sameSite && "SameSite"].filter(Boolean).join(", ")})`).join("; ")}. Without them, a login cookie can be stolen by a script or sent with requests from other sites.`,
            fix: "Set cookies with: Secure; HttpOnly; SameSite=Lax (HttpOnly can be skipped only for cookies your own JavaScript must read).",
          },
    );
  }
  return results;
}
