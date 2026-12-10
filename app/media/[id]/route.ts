import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { images } from "@/lib/storage";
import { id } from "@/lib/rules";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const key = id.safeParse((await params).id);
  if (!key.success) return new Response(null, { status: 404 });
  const asset = await db.asset.findUnique({ where: { id: key.data }, include: {
    item: { select: { request: { select: { sellerId: true } }, inventoryByitem: { select: { listingByinventory: { select: { state: true } } } } } },
    order: { select: { buyerId: true } }
  } });
  const actor = await currentUser();
  const publiclyVisible = (asset?.kind === "ITEM" || asset?.kind === "INSPECTION") && asset.item?.inventoryByitem?.listingByinventory?.state === "PUBLISHED";
  const authorized = actor && asset && (actor.id === asset.ownerId || actor.id === asset.item?.request.sellerId ||
    actor.id === asset.order?.buyerId || actor.role === "ADMIN" || (actor.role === "STAFF" && asset.kind !== "PAYMENT"));
  if (!asset || (!publiclyVisible && !authorized)) return new Response(null, { status: 404 });
  const bytes = await images.load(asset.id).catch(() => null);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), { headers: {
    "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"
  } });
}
