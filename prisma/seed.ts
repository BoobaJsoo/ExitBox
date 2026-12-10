import bcrypt from "bcryptjs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { catalog } from "./catalog";
import { datasets } from "./datasets";
import { demoDescriptions } from "./demo-content";
import { db } from "../lib/db";
import { images } from "../lib/storage";
import { addTime, days } from "../lib/rules";
import { checkoutHours } from "../lib/policies";

const demoAccounts = [
  ["seller", "CUSTOMER"], ["buyer", "CUSTOMER"], ["staff", "STAFF"], ["admin", "ADMIN"]
] as const;

async function main() {
  const demo = process.env.EXITBOX_DEMO === "true";
  const databaseUrl = process.env.DATABASE_URL;
  const hostedDemo = process.env.EXITBOX_HOSTED_DEMO === "true";
  const localHost = databaseUrl && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(databaseUrl).hostname);
  if (demo && databaseUrl && !localHost && !hostedDemo) {
    throw new Error("Hosted demo seeds require EXITBOX_HOSTED_DEMO=true and separate account passwords");
  }
  const demoPasswords = demoAccounts.map(([name]) => hostedDemo ? process.env[`EXITBOX_DEMO_${name.toUpperCase()}_PASSWORD`] ?? "" : "ExitBoxDemo2026!");
  if (demo && hostedDemo && (new Set(demoPasswords).size !== demoAccounts.length || demoPasswords.some(password =>
    password.length < 24 || Buffer.byteLength(password) > 72))) {
    throw new Error("Hosted demo accounts require four distinct passwords of at least 24 characters and at most 72 bytes");
  }
  const warehouse = await db.warehouse.upsert({ where: { name: "ExitBox 01" }, update: {}, create: { name: "ExitBox 01" } });
  for (const [slug, zh, en, types] of catalog) {
    const category = await db.category.upsert({ where: { slug }, create: { slug, zh, en }, update: { zh, en } });
    for (const entry of types) {
      const [zh, en] = entry.split("|");
      const attributes = slug === "books" ? ["edition", "language"] : slug === "tech" || slug === "appliances" ? ["power", "dimensions"] : ["dimensions"];
      await db.productType.upsert({
        where: { categoryId_zh: { categoryId: category.id, zh } }, update: { en, attributes },
        create: { categoryId: category.id, zh, en, attributes }
      });
    }
  }
  for (const source of datasets) {
    await db.dataset.upsert({ where: { name: source.name }, create: source, update: source });
  }
  if (!demo) {
    const email = process.env.EXITBOX_ADMIN_EMAIL;
    const password = process.env.EXITBOX_ADMIN_PASSWORD;
    if (email && password && password.length >= 14 && Buffer.byteLength(password) <= 72) {
      if (!(await db.user.findUnique({ where: { email: email.trim().toLowerCase() } }))) {
        await db.user.create({ data: { email: email.trim().toLowerCase(), name: "ExitBox 管理员", role: "ADMIN", passwordHash: await bcrypt.hash(password, 12) } });
      }
    }
    return;
  }
  const hashes = hostedDemo ? await Promise.all(demoPasswords.map(password => bcrypt.hash(password, 12))) :
    Array<string>(demoAccounts.length).fill(await bcrypt.hash(demoPasswords[0], 12));
  const actors = await Promise.all(demoAccounts.map(([name, role], index) => db.user.upsert({
    where: { email: name + "@demo.exitbox.test" }, update: {},
    create: { email: name + "@demo.exitbox.test", name: "Demo " + name, role, demo: true, passwordHash: hashes[index] }
  })));
  if (actors.some((actor, index) => !actor.demo || actor.role !== demoAccounts[index][1])) {
    throw new Error("An existing account conflicts with a demo account");
  }
  const [seller, buyer, staff, admin] = actors;
  const location = await db.location.upsert({ where: { warehouseId_label: { warehouseId: warehouse.id, label: "DEMO-A01" } },
    create: { warehouseId: warehouse.id, label: "DEMO-A01", capacity: 100 }, update: {} });
  const now = new Date();
  const tomorrow = new Date(now.toISOString().slice(0, 10) + "T02:00:00Z");
  const slots = ["PICKUP_DROP", "PICKUP_HOME", "COLLECTION", "DELIVERY"].flatMap(purpose => {
    const times = purpose === "COLLECTION" || purpose === "DELIVERY" ? checkoutHours : [10];
    return [1, 2, 3, 7, 14, 28].flatMap(offset => times.map(hour => ({
      purpose, point: "ExitBox 演示服务点 / Demo desk", capacity: 12,
      startsAt: addTime(tomorrow, days(offset) + (hour - 10) * 3600000)
    })));
  });
  await db.slot.createMany({ data: slots, skipDuplicates: true });
  const types = await db.productType.findMany({ include: { category: true }, orderBy: { en: "asc" } });
  const examples = catalog.flatMap(([slug, , , entries]) => entries.slice(0, 4).map(entry => {
    const [zh] = entry.split("|");
    return types.find(type => type.zh === zh && type.category.slug === slug)!;
  }));
  for (const [index, type] of examples.entries()) {
    const number = String(index).padStart(2, "0");
    const submissionKey = "demo-" + number;
    const photo = await readFile(join(process.cwd(), "prisma", "demo-images", number + ".webp"));
    const [descriptionZh, descriptionEn] = demoDescriptions[index];
    const existing = await db.saleRequest.findUnique({ where: { sellerId_submissionKey: { sellerId: seller.id, submissionKey } },
      include: { itemByrequest: { include: { assetByitem: { where: { kind: "ITEM", ownerId: seller.id } }, inventoryByitem: true } } } });
    if (existing) {
      const item = existing.demo ? existing.itemByrequest.find(row => row.typeName === type.zh) : undefined;
      if (!item || item.assetByitem.length !== 1) continue;
      await images.replace(item.assetByitem[0].id, photo);
      await db.item.updateMany({ where: { id: item.id, descriptionZh: "", descriptionEn: "" }, data: { descriptionZh, descriptionEn } });
      if (item.inventoryByitem) await db.listing.updateMany({ where: {
        inventoryId: item.inventoryByitem.id, demo: true, descriptionZh: "独立编写的课堂演示样品。图片为占位图。",
        descriptionEn: "Independently authored classroom fixture with a placeholder image."
      }, data: { descriptionZh, descriptionEn } });
      continue;
    }
    const assetId = randomUUID();
    const postgresImages = process.env.STORAGE_BACKEND === "postgres";
    if (!postgresImages) await images.save(assetId, photo);
    await db.$transaction(async tx => {
      if (postgresImages) await tx.imagePayload.create({ data: { id: assetId, bytes: Uint8Array.from(photo) } });
      const request = await tx.saleRequest.create({ data: { sellerId: seller.id, submissionKey, demo: true } });
      const condition = index % 3 === 0 ? "LIKE_NEW" : index % 3 === 1 ? "GOOD" : "FAIR";
      const item = await tx.item.create({ data: {
        requestId: request.id, categoryId: type.categoryId, typeName: type.zh, typeNameEn: type.en,
        service: "CONSIGN", titleZh: type.zh, titleEn: type.en, descriptionZh, descriptionEn,
        condition, review: "REVIEWING", defects: "轻微使用痕迹 / Light signs of use"
      } });
      await tx.asset.create({ data: { id: assetId, ownerId: seller.id, itemId: item.id, kind: "ITEM", mime: "image/webp" } });
      const quote = await tx.quote.create({ data: { itemId: item.id, staffId: staff.id, stage: index === 31 ? "PRELIMINARY" : "FINAL",
        version: 1, price: 1800 + 410 * index, commissionBps: 2000, durationDays: 180,
        minimum: 1500 + index * 400, validUntil: addTime(now, days(3)) } });
      if (index === 31) return;
      await tx.quoteDecision.create({ data: { quoteId: quote.id, sellerId: seller.id, decision: "ACCEPTED" } });
      await tx.inspection.create({ data: { itemId: item.id, staffId: staff.id, result: "PASS", identity: type.en, condition, defects: item.defects, functionTests: "演示质检 / Demo inspection" } });
      const sold = index === 30;
      const inventory = await tx.inventory.create({ data: { itemId: item.id, locationId: sold ? null : location.id, custody: sold ? "OUT" : "STORED", owner: sold ? "BUYER" : "SELLER" } });
      await tx.movement.create({ data: { inventoryId: inventory.id, staffId: staff.id, toId: location.id, kind: "ADMISSION" } });
      if (sold) await tx.movement.create({ data: { inventoryId: inventory.id, staffId: staff.id, fromId: location.id, kind: "FULFILLMENT" } });
      const contract = await tx.consignment.create({ data: { itemId: item.id, quoteId: quote.id, startsAt: now, expiresAt: addTime(now, days(180)), state: sold ? "SOLD" : "ACTIVE" } });
      const listing = await tx.listing.create({ data: { inventoryId: inventory.id, titleZh: type.zh, titleEn: type.en,
        descriptionZh, descriptionEn,
        price: quote.price, condition, defects: item.defects, state: sold ? "WITHDRAWN" : "PUBLISHED", demo: true } });
      await tx.listingPrice.create({ data: { listingId: listing.id, staffId: staff.id, price: listing.price } });
      if (sold) {
        const order = await tx.order.create({ data: { buyerId: buyer.id, submissionKey, subtotal: quote.price, expiresAt: now, state: "FULFILLED", demo: true } });
        const line = await tx.orderLine.create({ data: { orderId: order.id, listingId: listing.id, inventoryId: inventory.id, consignmentId: contract.id, price: quote.price, commission: quote.price / 5 } });
        await tx.payment.create({ data: { orderId: order.id, adminId: admin.id, amount: quote.price, reference: "DEMO-PAYMENT" } });
        await tx.fulfillment.create({ data: { orderId: order.id, kind: "COLLECTION", state: "COMPLETED", reference: "DEMO-COLLECTION", completedAt: now } });
        await tx.settlement.create({ data: { orderLineId: line.id, sellerId: seller.id, amount: quote.price * 4 / 5, eligibleAt: now, paidAt: now, paidById: admin.id, reference: "DEMO-SETTLEMENT" } });
      }
    }, { timeout: hostedDemo ? 30_000 : 5_000 });
  }
}

main().catch(error => {
  console.error("Seed failed", error instanceof Prisma.PrismaClientKnownRequestError ? error.code : error instanceof Error ? error.name : "UnknownError");
  process.exitCode = 1;
}).finally(() => db.$disconnect());
