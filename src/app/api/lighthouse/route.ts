// API — POST /api/lighthouse  { "url": "https://example.com/", "strategy": "mobile" }  ->  LighthouseReport (JSON)
// Only called when the visitor opens "Technical details" at the bottom of the report.

import { runLighthouse, LighthouseUnavailableError } from "@/lib/lighthouse";
import { normalizeUrl, InvalidUrlError } from "@/lib/url";
import { allowRequest } from "@/lib/rateLimit";

export const maxDuration = 60;

export async function POST(request: Request) {
  // BLOCK A — Same limit as the other routes: a few runs per visitor per minute.
  const ip = request.headers.get("x-nf-client-connection-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!allowRequest(`lighthouse:${ip}`)) {
    return Response.json({ error: "Too many requests. Please wait a minute." }, { status: 429 });
  }

  // BLOCK B — Check the request: an address, and "mobile" or "desktop".
  const body = await request.json().catch(() => null);
  if (typeof body?.url !== "string" || body.url.length > 500) {
    return Response.json({ error: "Please send a website address." }, { status: 400 });
  }
  const strategy = body.strategy === "desktop" ? "desktop" : "mobile";

  // BLOCK C — Without a Google key, the free API refuses: say so plainly.
  const key = process.env.PSI_API_KEY;
  if (!key) {
    return Response.json({ error: "Lighthouse details are not switched on for this server (no Google API key)." }, { status: 503 });
  }

  // BLOCK D — Run it, and turn each known error into a clear message.
  try {
    return Response.json(await runLighthouse(normalizeUrl(body.url), strategy, key));
  } catch (err) {
    if (err instanceof InvalidUrlError) return Response.json({ error: err.message }, { status: 400 });
    if (err instanceof LighthouseUnavailableError) return Response.json({ error: err.message }, { status: 502 });
    console.error(err);
    return Response.json({ error: "Lighthouse took too long or failed. Please try again." }, { status: 500 });
  }
}
