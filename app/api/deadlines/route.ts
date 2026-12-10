import { timingSafeEqual } from "node:crypto";
import { processDeadlines } from "@/lib/buying";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return new Response(null, { status: 404 });
  const expected = Buffer.from("Bearer " + secret);
  const received = Buffer.from(request.headers.get("authorization") ?? "");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return new Response(null, { status: 401 });
  }
  await processDeadlines(null);
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
