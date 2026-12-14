// CHECK 1 — Does the site use HTTPS, and does http:// send visitors to https://?

import type { CheckResult } from "../types";

export interface HttpsFacts {
  httpsWorks: boolean; // the https:// version answered
  httpStatus: number | null; // what http:// answered (null = no answer)
  httpRedirectsTo: string | null; // where http:// redirects, if it does
}

export function analyzeHttps(f: HttpsFacts): CheckResult[] {
  const results: CheckResult[] = [];

  // BLOCK A — Is HTTPS available at all?
  results.push(
    f.httpsWorks
      ? { id: "https", category: "https", status: "pass", title: "HTTPS", message: "Your site is available over HTTPS: what visitors type and see is encrypted." }
      : {
          id: "https", category: "https", status: "fail", title: "HTTPS",
          message: "Your site does not work over HTTPS. Anyone on the same Wi-Fi or network can read or change what your visitors send and see, including forms and passwords. Browsers mark the site \"Not secure\".",
          fix: "Turn on a free certificate (Let's Encrypt) in your hosting panel, or ask your host to enable HTTPS.",
        },
  );

  // BLOCK B — Does the old http:// address redirect to https://?
  if (f.httpStatus === null) {
    results.push({ id: "http-redirect", category: "https", status: "info", title: "http:// redirect", message: "The http:// version of your site does not answer, so visitors cannot land on an unencrypted page." });
  } else if (f.httpRedirectsTo?.startsWith("https://")) {
    results.push({ id: "http-redirect", category: "https", status: "pass", title: "http:// redirect", message: "Visitors who type http:// are sent to the secure https:// version." });
  } else {
    results.push({
      id: "http-redirect", category: "https", status: f.httpsWorks ? "fail" : "info", title: "http:// redirect",
      message: "The http:// version of your site opens without encryption instead of sending visitors to https://. Old links and people typing your address land on the unsafe version.",
      fix: "Add a permanent (301) redirect from http:// to https:// in your hosting panel or server configuration.",
    });
  }
  return results;
}
