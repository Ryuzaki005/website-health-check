import { describe, it, expect } from "vitest";
import { normalizeUrl, InvalidUrlError } from "./url";

// These tests describe what normalizeUrl must do. Make them pass (npm test).
describe("normalizeUrl", () => {
  it("adds https:// when the visitor types a bare domain", () => {
    expect(normalizeUrl("example.com")).toBe("https://example.com/");
  });

  it("trims spaces and lowercases the host", () => {
    expect(normalizeUrl("  HTTP://Example.COM  ")).toBe("http://example.com/");
  });

  it("keeps the path and the query string", () => {
    expect(normalizeUrl("https://example.com/shop?page=2")).toBe("https://example.com/shop?page=2");
  });

  it("refuses other protocols", () => {
    expect(() => normalizeUrl("ftp://example.com")).toThrow(InvalidUrlError);
    expect(() => normalizeUrl("javascript:alert(1)")).toThrow(InvalidUrlError);
  });

  it("refuses empty input and text that is not a URL", () => {
    expect(() => normalizeUrl("   ")).toThrow(InvalidUrlError);
    expect(() => normalizeUrl("not a url")).toThrow(InvalidUrlError);
  });

  it("refuses URLs with a username or password", () => {
    // "https://user:pass@example.com" can hide where the request really goes
    expect(() => normalizeUrl("https://user:pass@example.com")).toThrow(InvalidUrlError);
  });
});
