import { describe, it, expect } from "vitest";
import { megabytes, visitsPerGigabyte, shortUrl } from "./format";

describe("format", () => {
  it("shows small pages in KB and big ones in MB", () => {
    expect(megabytes(45_000)).toBe("45 KB");
    expect(megabytes(453)).toBe("<1 KB");
    expect(megabytes(2_345_678)).toBe("2.35 MB");
    expect(megabytes(12_300_000)).toBe("12.3 MB");
  });
  it("counts visits per 1 GB bundle", () => {
    expect(visitsPerGigabyte(2_000_000)).toBe(500);
  });
  it("shortens long addresses", () => {
    expect(shortUrl("https://a.com/x.js")).toBe("a.com/x.js");
  });
});
