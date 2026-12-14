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
});
