// STEP 2 — SSRF protection (Server-Side Request Forgery).
//
// Our server downloads any address a visitor types. Without these rules, someone
// could type http://localhost, http://169.254.169.254 (the cloud's secret
// metadata service) or a private 10.x.x.x address, and use OUR server to reach
// machines that are not on the public internet.

import dns from "node:dns";
import net from "node:net";

export class BlockedUrlError extends Error {}

// BLOCK A — Address ranges that are NOT the public internet.
// (loopback, private networks, link-local, carrier NAT, documentation, multicast…)
// (Two separate lists: Node would otherwise match IPv4 addresses against IPv6 rules.)
const BLOCKED_V4 = new net.BlockList();
const BLOCKED_V6 = new net.BlockList();
for (const [range, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24],
  ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) BLOCKED_V4.addSubnet(range, bits, "ipv4");
for (const [range, bits] of [
  ["::", 128], ["::1", 128], ["::ffff:0:0", 96], ["64:ff9b::", 96], ["100::", 64],
  ["2001:db8::", 32], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
  // Three old IPv6 forms that can still lead to a private machine:
  // ::/96 is "IPv4-compatible" ([::127.0.0.1] is 127.0.0.1), fec0::/10 is the old private
  // "site-local" range, and 6to4 (2002::/16) carries an IPv4 address ([2002:7f00:1::] is 127.0.0.1).
  ["::", 96], ["fec0::", 10], ["2002::", 16],
] as const) BLOCKED_V6.addSubnet(range, bits, "ipv6");

// BLOCK B — Is this one IP address on the public internet?
export function isPublicIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 0) return false; // not an IP at all
  // "::ffff:127.0.0.1" is an IPv4 address written in IPv6 form: check the IPv4 part
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return isPublicIp(mapped[1]);
  return version === 4 ? !BLOCKED_V4.check(ip, "ipv4") : !BLOCKED_V6.check(ip, "ipv6");
}

// BLOCK C — Rules on the address itself, before any network call.
export function assertSafeUrl(url: URL): void {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new BlockedUrlError("Only http and https addresses can be checked.");
  }
  // Only the normal web ports: no probing of databases or admin panels on other ports
  if (url.port !== "" && url.port !== "80" && url.port !== "443") {
    throw new BlockedUrlError("Only websites on the standard ports (80 and 443) can be checked.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new BlockedUrlError("This address points to a private network.");
  }
  if (net.isIP(host) && !isPublicIp(host)) {
    throw new BlockedUrlError("This address points to a private network.");
  }
}

// BLOCK D — The DNS lookup our HTTP requests use.
// It runs at the moment the connection opens, so a domain cannot pass the
// check and then switch to a private IP a second later ("DNS rebinding").
type LookupCallback = (err: Error | null, address: string | dns.LookupAddress[], family?: number) => void;

export function safeLookup(hostname: string, options: dns.LookupOptions | LookupCallback, callback?: LookupCallback): void {
  const cb = (typeof options === "function" ? options : callback) as LookupCallback;
  const wantsAll = typeof options === "object" && options.all === true;
  dns.lookup(hostname, { all: true }, (err, addresses) => {
    if (err) return cb(err, "");
    if (addresses.length === 0 || addresses.some((a) => !isPublicIp(a.address))) {
      return cb(new BlockedUrlError("This address points to a private network."), "");
    }
    if (wantsAll) return cb(null, addresses);
    cb(null, addresses[0].address, addresses[0].family);
  });
}
