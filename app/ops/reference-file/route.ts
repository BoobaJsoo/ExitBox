import { readFile } from "node:fs/promises";
import { currentUser } from "@/lib/auth";
import { marketReferencePath } from "@/lib/market-reference";

export async function GET() {
  const actor = await currentUser();
  if (!actor || actor.role !== "ADMIN") return new Response(null, { status: 404 });
  const bytes = await readFile(marketReferencePath()).catch(() => null);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": 'attachment; filename="campus-prices.xlsx"', "Cache-Control": "private, no-store"
  } });
}
