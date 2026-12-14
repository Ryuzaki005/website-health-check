// STEP 3 — The only way this app downloads anything from the internet.
//
// Every request goes through safeRequest(): it applies the SSRF rules, a time
// limit and a size limit, and it records the TLS certificate it saw.

import http from "node:http";
import https from "node:https";
import zlib from "node:zlib";
import type { TLSSocket } from "node:tls";
import { assertSafeUrl, safeLookup } from "./ssrf";

export interface TlsInfo {
  authorized: boolean; // true if the certificate is trusted and matches the domain
  authorizationError: string | null; // e.g. "CERT_HAS_EXPIRED"
  validTo: string | null; // expiry date, as sent by the server
  issuer: string | null; // who signed it, e.g. "Let's Encrypt"
  protocol: string | null; // e.g. "TLSv1.3"
}

export interface SafeResponse {
  url: string;
  status: number;
  headers: http.IncomingHttpHeaders; // names are lowercase; "set-cookie" is a list
  body: Buffer; // decompressed if decode: true, else the raw bytes that travelled
  bytes: number; // raw bytes received (headers not counted)
  truncated: boolean; // true if we stopped at maxBytes
  tls: TlsInfo | null;
}

interface Options {
  method?: "GET" | "HEAD";
  timeoutMs?: number;
  maxBytes?: number;
  decode?: boolean; // unzip the body so we can read the HTML
}

const USER_AGENT = "WebsiteHealthCheck/1.0 (passive security check; reads public pages only)";

// BLOCK A — One request, no redirects followed.
export function safeRequest(target: string, options: Options = {}): Promise<SafeResponse> {
  const { method = "GET", timeoutMs = 8000, maxBytes = 3_000_000, decode = false } = options;
  const url = new URL(target);
  assertSafeUrl(url); // SSRF rules on the address itself

  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(
      url,
      {
        method,
        lookup: safeLookup, // SSRF rules on the IP, at connection time
        agent: false, // a fresh connection, so the certificate we read is this site's
        rejectUnauthorized: false, // read sites with bad certificates too: we REPORT the problem
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          "user-agent": USER_AGENT,
          accept: "text/html,application/xhtml+xml,*/*;q=0.8",
          "accept-encoding": "gzip, deflate, br",
        },
      },
      (res) => {
        // BLOCK B — Read the certificate from the connection.
        const socket = res.socket as TLSSocket;
        let tls: TlsInfo | null = null;
        if (url.protocol === "https:" && typeof socket.getPeerCertificate === "function") {
          const cert = socket.getPeerCertificate();
          tls = {
            authorized: socket.authorized,
            authorizationError: socket.authorizationError ? String(socket.authorizationError) : null,
            validTo: cert?.valid_to ?? null,
            issuer: (cert?.issuer?.O as string | undefined) ?? (cert?.issuer?.CN as string | undefined) ?? null,
            protocol: socket.getProtocol(),
          };
        }

        // BLOCK C — Read the body, but never more than maxBytes.
        const chunks: Buffer[] = [];
        let bytes = 0;
        let truncated = false;
        res.on("data", (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > maxBytes) {
            truncated = true;
            res.destroy();
            finish();
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", finish);
        res.on("close", finish); // the connection closed early (time limit): keep what we got
        res.on("error", (err) => (truncated ? finish() : reject(err)));

        let done = false;
        function finish() {
          if (done) return;
          done = true;
          const raw = Buffer.concat(chunks);
          resolve({
            url: url.toString(),
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: decode && !truncated ? decompress(raw, res.headers["content-encoding"]) : raw,
            bytes,
            truncated,
            tls,
          });
        }
      },
    );
    req.on("error", reject);
    req.end();
  });
}

// BLOCK D — Unzip a body the server compressed.
function decompress(raw: Buffer, encoding: string | undefined): Buffer {
  try {
    if (encoding === "gzip") return zlib.gunzipSync(raw);
    if (encoding === "br") return zlib.brotliDecompressSync(raw);
    if (encoding === "deflate") return zlib.inflateSync(raw);
  } catch {
    // a broken compressed body: keep the raw bytes
  }
  return raw;
}

// BLOCK E — Follow redirects (at most 5), checking every new address again.
export async function fetchFollow(target: string, options: Options = {}): Promise<SafeResponse & { redirects: string[] }> {
  const redirects: string[] = [];
  let current = target;
  for (let hop = 0; hop <= 5; hop++) {
    const res = await safeRequest(current, options);
    const location = res.headers.location;
    if (res.status >= 300 && res.status < 400 && location) {
      redirects.push(current);
      current = new URL(location, current).toString(); // a relative "Location" is allowed
      continue;
    }
    return { ...res, redirects };
  }
  throw new Error("Too many redirects.");
}
