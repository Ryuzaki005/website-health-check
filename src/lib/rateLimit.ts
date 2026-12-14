// A simple limit: at most N scans per visitor IP per minute, so nobody can
// use our server to hammer a website. (Kept in memory: it resets when the
// server restarts, which is enough for a free public tool.)

const hits = new Map<string, number[]>();

export function allowRequest(ip: string, limit = 5, windowMs = 60_000): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(ip, recent);
    return false;
  }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}
