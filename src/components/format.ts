// Small helpers to show numbers the way people read them.

export function megabytes(bytes: number): string {
  if (bytes < 1000) return bytes === 0 ? "0 KB" : "<1 KB";
  const mb = bytes / 1_000_000;
  return mb < 0.1 ? `${(bytes / 1000).toFixed(0)} KB` : `${mb.toFixed(mb < 10 ? 2 : 1)} MB`;
}

// How many visits fit in a 1 GB data bundle
export function visitsPerGigabyte(bytes: number): number {
  return bytes > 0 ? Math.floor(1_000_000_000 / bytes) : 0;
}

export function shortUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.length > 38 ? `…${u.pathname.slice(-36)}` : u.pathname;
    return `${u.hostname}${path}`;
  } catch {
    return url;
  }
}
