import { describe, it, expect } from "vitest";
import { isPublicIp, assertSafeUrl, BlockedUrlError } from "./ssrf";

describe("isPublicIp", () => {
  it("accepts public addresses", () => {
    expect(isPublicIp("8.8.8.8")).toBe(true);
    expect(isPublicIp("2606:4700:4700::1111")).toBe(true);
  });

  it("refuses loopback, private and cloud metadata addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.5", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1"]) {
      expect(isPublicIp(ip), ip).toBe(false);
    }
  });

  it("refuses IPv4 addresses hidden in IPv6 form", () => {
    expect(isPublicIp("::ffff:127.0.0.1")).toBe(false);
    expect(isPublicIp("::ffff:8.8.8.8")).toBe(true);
  });

  it("still refuses every IPv6 range it refused before", () => {
    for (const ip of [
      "::", "::1", // unspecified, loopback
      "::ffff:0:0", "::ffff:7f00:1", "::ffff:ffff:ffff", // IPv4-mapped (::ffff:0:0/96), written in hex
      "64:ff9b::7f00:1", "100::1", "2001:db8::1", // NAT64, discard, documentation
      "fc00::", "fdff:ffff:ffff:ffff:ffff:ffff:ffff:ffff", // private (fc00::/7)
      "fe80::1", "ff02::1", // link-local, multicast
    ]) {
      expect(isPublicIp(ip), ip).toBe(false);
    }
  });

  // The three ranges added on 15 Dec 2026: first and last address, addresses that hide
  // a private one, then the neighbours just outside.
  it("refuses IPv4-compatible addresses (::/96), up to its last address", () => {
    // ::127.0.0.1 is how DNS can write ::7f00:1; ::a9fe:a9fe is 169.254.169.254
    for (const ip of ["::", "::2", "::127.0.0.1", "::7f00:1", "::a9fe:a9fe", "::ffff:ffff"]) {
      expect(isPublicIp(ip), ip).toBe(false);
    }
    expect(isPublicIp("::1:0:0")).toBe(true); // the first address after ::/96
  });

  it("refuses the old site-local range (fec0::/10)", () => {
    for (const ip of ["fec0::", "fec0::1", "feff:ffff:ffff:ffff:ffff:ffff:ffff:ffff"]) {
      expect(isPublicIp(ip), ip).toBe(false);
    }
    // Its neighbours were refused already: link-local (fe80::/10) just before, multicast (ff00::/8) just after
    expect(isPublicIp("febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff")).toBe(false);
    expect(isPublicIp("ff00::")).toBe(false);
  });

  it("refuses 6to4 addresses (2002::/16), which carry an IPv4 address", () => {
    // 2002:7f00:1:: carries 127.0.0.1, 2002:a00:1:: 10.0.0.1, 2002:a9fe:a9fe:: 169.254.169.254
    for (const ip of ["2002::", "2002:7f00:1::", "2002:a00:1::", "2002:a9fe:a9fe::", "2002:ffff:ffff:ffff:ffff:ffff:ffff:ffff"]) {
      expect(isPublicIp(ip), ip).toBe(false);
    }
    expect(isPublicIp("2001:ffff:ffff:ffff:ffff:ffff:ffff:ffff")).toBe(true); // just before
    expect(isPublicIp("2003::")).toBe(true); // just after
  });
});

describe("assertSafeUrl", () => {
  it("lets a normal website through", () => {
    expect(() => assertSafeUrl(new URL("https://example.com/"))).not.toThrow();
  });

  it("blocks localhost, private IPs and unusual ports", () => {
    for (const u of ["http://localhost/", "http://127.0.0.1/", "http://[::1]/", "http://192.168.0.1/", "http://printer.local/", "https://example.com:8080/"]) {
      expect(() => assertSafeUrl(new URL(u)), u).toThrow(BlockedUrlError);
    }
  });

  it("blocks the three old IPv6 forms of a private address", () => {
    for (const u of ["http://[::127.0.0.1]/", "http://[fec0::1]/", "http://[2002:7f00:1::]/"]) {
      expect(() => assertSafeUrl(new URL(u)), u).toThrow(BlockedUrlError);
    }
  });
});
