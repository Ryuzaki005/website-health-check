// Tests for POST /api/scan: what the visitor reads when a scan cannot start.
// The route normally goes out to the internet. Here the DNS answer is faked, and fetch (used by
// the email lookup, DNS over HTTPS) fails at once, so these tests need no network.

import { describe, it, expect, vi, afterEach } from "vitest";
import dns from "node:dns";
import { POST } from "./route";

// BLOCK A — Fake network: DNS always gives the same answer, fetch always fails.
type LookupCallback = (err: Error | null, addresses: dns.LookupAddress[]) => void;

function fakeNetwork(dnsAnswer: dns.LookupAddress[] | Error) {
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("no network in tests"); }));
  vi.spyOn(dns, "lookup").mockImplementation(((_hostname: string, _options: object, callback: LookupCallback) => {
    if (dnsAnswer instanceof Error) callback(dnsAnswer, []);
    else callback(null, dnsAnswer);
  }) as unknown as typeof dns.lookup);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// BLOCK B — Send one address to the route, the way the page does.
async function scan(url: string) {
  const res = await POST(new Request("http://localhost/api/scan", { method: "POST", body: JSON.stringify({ url }) }));
  return { status: res.status, body: await res.json() };
}

// BLOCK C — The answers.
describe("POST /api/scan", () => {
  it("says plainly that a name pointing to a private network is refused", async () => {
    fakeNetwork([{ address: "127.0.0.1", family: 4 }]); // what a name like 127.0.0.1.nip.io answers
    expect(await scan("intranet.example.com")).toEqual({ status: 400, body: { error: "This address points to a private network." } });
  });

  it("still says 'could not reach' when the name does not exist", async () => {
    fakeNetwork(Object.assign(new Error("getaddrinfo ENOTFOUND no-such-site.example.com"), { code: "ENOTFOUND" }));
    expect(await scan("no-such-site.example.com")).toEqual({
      status: 422,
      body: { error: "We could not reach this website. Check the address, or try again in a minute." },
    });
  });
});
