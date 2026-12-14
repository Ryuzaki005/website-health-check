// API — POST /api/weight  { "url": "https://example.com/" }  ->  PageWeight (JSON)
// Separate from /api/scan so the report shows first and the weight follows.

import { measureWeight, pageSpeedWeight } from "@/lib/weight";
import { normalizeUrl, InvalidUrlError } from "@/lib/url";
import { BlockedUrlError } from "@/lib/ssrf";
import { allowRequest } from "@/lib/rateLimit";

export const maxDuration = 60;

export async function POST(request: Request) {
  const ip = request.headers.get("x-nf-client-connection-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!allowRequest(`weight:${ip}`)) {
    return Response.json({ error: "Too many requests. Please wait a minute." }, { status: 429 });
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.url !== "string" || body.url.length > 500) {
    return Response.json({ error: "Please send a website address." }, { status: 400 });
  }
  try {
    const url = normalizeUrl(body.url);
    // BLOCK A — A real browser test if we have a Google key, our own measure otherwise.
    const key = process.env.PSI_API_KEY;
    if (key) {
      try {
        return Response.json(await pageSpeedWeight(url, key));
      } catch (err) {
        console.error("PageSpeed failed, measuring ourselves", err);
      }
    }
    return Response.json(await measureWeight(url));
  } catch (err) {
    if (err instanceof InvalidUrlError || err instanceof BlockedUrlError) return Response.json({ error: err.message }, { status: 400 });
    console.error(err);
    return Response.json({ error: "We could not measure this page." }, { status: 500 });
  }
}
