// CHECK 3 — The TLS certificate: the site's ID card for HTTPS.

import type { CheckResult } from "../types";
import type { TlsInfo } from "../http";

const DAY = 86_400_000;

// BLOCK A — Turn a technical error code into a sentence for the owner.
const ERRORS: Record<string, string> = {
  CERT_HAS_EXPIRED: "Your certificate has expired. Browsers show a full-page warning and most visitors leave.",
  ERR_TLS_CERT_ALTNAME_INVALID: "Your certificate was issued for a different domain name, so browsers show a security warning.",
  DEPTH_ZERO_SELF_SIGNED_CERT: "Your certificate is self-signed (not issued by a trusted authority), so browsers show a security warning.",
  SELF_SIGNED_CERT_IN_CHAIN: "Your certificate chain contains a self-signed certificate, so browsers show a security warning.",
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: "Your server does not send the full certificate chain. Some phones and browsers will show a security warning.",
};

export function analyzeCertificate(tls: TlsInfo | null, now: Date = new Date()): CheckResult[] {
  // BLOCK B — No HTTPS at all: the HTTPS check already explains it.
  if (!tls) {
    return [{ id: "certificate", category: "certificate", status: "fail", title: "Certificate", message: "No certificate could be read, because the site does not answer over HTTPS." }];
  }
  const results: CheckResult[] = [];

  // BLOCK C — Is it trusted, and for the right name?
  if (tls.authorized) {
    results.push({ id: "certificate", category: "certificate", status: "pass", title: "Certificate", message: `Your certificate is valid and trusted${tls.issuer ? ` (issued by ${tls.issuer})` : ""}.` });
  } else {
    const code = tls.authorizationError ?? "UNKNOWN";
    results.push({ id: "certificate", category: "certificate", status: "fail", title: "Certificate", message: ERRORS[code] ?? `Browsers do not trust your certificate (${code}) and will show a security warning.`, fix: "Renew or reinstall the certificate in your hosting panel (Let's Encrypt is free)." });
  }

  // BLOCK D — How many days before it expires?
  if (tls.validTo) {
    const days = Math.floor((new Date(tls.validTo).getTime() - now.getTime()) / DAY);
    if (days >= 0) {
      results.push(
        days < 14
          ? { id: "cert-expiry", category: "certificate", status: "fail", title: "Certificate expiry", message: `Your certificate expires in ${days} days. After that, visitors will see a security warning.`, fix: "Renew it now, and turn on automatic renewal." }
          : days < 30
            ? { id: "cert-expiry", category: "certificate", status: "warn", title: "Certificate expiry", message: `Your certificate expires in ${days} days. Check that automatic renewal is on.` }
            : { id: "cert-expiry", category: "certificate", status: "pass", title: "Certificate expiry", message: `Your certificate is valid for ${days} more days.` },
      );
    }
  }

  // BLOCK E — Is the encryption protocol modern? (TLS 1.0 and 1.1 are retired.)
  if (tls.protocol) {
    results.push(
      tls.protocol === "TLSv1.3" || tls.protocol === "TLSv1.2"
        ? { id: "tls-version", category: "certificate", status: "pass", title: "Encryption protocol", message: `Your server uses ${tls.protocol.replace("v", " ")}, a modern protocol.` }
        : { id: "tls-version", category: "certificate", status: "fail", title: "Encryption protocol", message: `Your server uses ${tls.protocol}, which is outdated and no longer considered safe.`, fix: "Enable TLS 1.2 and 1.3 only, in your server or hosting settings." },
    );
  }
  return results;
}
