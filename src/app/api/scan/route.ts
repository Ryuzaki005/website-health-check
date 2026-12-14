// API — POST /api/scan  { "url": "example.com" }  ->  ScanReport (JSON)

import { runScan, UnreachableError } from "@/lib/scan";
import { InvalidUrlError } from "@/lib/url";
import { BlockedUrlError } from "@/lib/ssrf";
import { allowRequest } from "@/lib/rateLimit";

export const maxDuration = 30; // seconds, where the host allows it

export async function POST(request: Request) {
  // BLOCK A — Limit each visitor to a few scans per minute.
  const ip = request.headers.get("x-nf-client-connection-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!allowRequest(`scan:${ip}`)) {
    return Response.json({ error: "Too many scans. Please wait a minute and try again." }, { status: 429 });
  }

  // BLOCK B — Read the address from the request body.
  const body = await request.json().catch(() => null);
  if (typeof body?.url !== "string" || body.url.length > 500) {
    return Response.json({ error: "Please send a website address." }, { status: 400 });
  }

  // BLOCK C — Run the scan; known problems become clear messages, bugs become 500.
  try {
    return Response.json(await runScan(body.url));
  } catch (err) {
    if (err instanceof InvalidUrlError || err instanceof BlockedUrlError) return Response.json({ error: err.message }, { status: 400 });
    if (err instanceof UnreachableError) return Response.json({ error: err.message }, { status: 422 });
    console.error(err);
    return Response.json({ error: "Something went wrong on our side. Please try again." }, { status: 500 });
  }
}
