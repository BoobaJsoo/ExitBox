import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Actor } from "../lib/auth";
import { actorSelect } from "../lib/auth";
import { db } from "../lib/db";
import * as sell from "../lib/selling";
import * as buy from "../lib/buying";
import { plan, snapAndSell } from "../lib/ai";
import { autoBuybackFen, consignmentPolicyVersion } from "../lib/policies";

const key = () => randomUUID();
const future = () => new Date(Date.now() + 86400000 * 10);
const past = () => new Date(Date.now() - 86400000);
const namespace = key();
const itemInput = { condition: "GOOD" as const, titleZh: "质检测试", titleEn: "Inspection test" };
const listingInput = { titleZh: "质检测试", titleEn: "Inspection test", descriptionZh: "测试商品", descriptionEn: "Test item", price: 10005, state: "PUBLISHED" };

describe.skipIf(process.env.EXITBOX_TEST_DB !== "true")("PostgreSQL transaction lifecycle", () => {
  let seller: Actor, buyer: Actor, other: Actor, staff: Actor, admin: Actor;
  let categoryId: string, pickupSlot: string, collectionSlot: string, deliverySlot: string, location: string;
  beforeAll(async () => {
    [seller, buyer, other, staff, admin] = await Promise.all(
      (["CUSTOMER", "CUSTOMER", "CUSTOMER", "STAFF", "ADMIN"] as const).map((role, index) =>
        db.user.create({ data: { email: index + "." + namespace + "@test.invalid", name: role, passwordHash: "unused", role }, select: actorSelect }))
    );
    const category = await db.category.create({ data: { slug: namespace, zh: "测试", en: "Test" } });
    categoryId = category.id;
    const warehouse = await db.warehouse.create({ data: { name: namespace } });
    location = (await db.location.create({ data: { warehouseId: warehouse.id, label: "A1", capacity: 100 } })).id;
    [pickupSlot, collectionSlot, deliverySlot] = await Promise.all(["PICKUP_DROP", "COLLECTION", "DELIVERY"].map(async purpose =>
      (await db.slot.create({ data: { purpose, startsAt: future(), capacity: 100, point: namespace } })).id));
  });
  afterAll(async () => { await db.$disconnect(); });
  async function apply(services: ("CONSIGN" | "BUYBACK")[]) {
    const request = await sell.submitSale(seller, key(), services.map(service => ({
      data: { ...itemInput, service, categoryId, typeName: "显示器" }, photos: [{ id: key(), mime: "image/webp" }]
    })));
    return db.item.findMany({ where: { requestId: request.id } });
  }
  async function quoteAndCollect(itemId: string) {
    const first = await sell.quoteItem(staff, itemId, { stage: "PRELIMINARY", price: 10005 });
    await sell.decideQuote(seller, itemId, first.id, "ACCEPTED");
    const pick = await sell.bookPickup(seller, { slotId: pickupSlot, itemIds: [itemId], contact: "household test" });
    await sell.pickupAction(staff, pick.id, "COMPLETED", [itemId]);
  }
  async function inspected(itemId: string, result = "PASS") {
    await sell.inspect(staff, itemId, { result, identity: "Lamp", condition: "GOOD", defects: "Scuffed", functionTests: "Power and controls tested" });
  }
  async function stock(service: "CONSIGN" | "BUYBACK" = "CONSIGN") {
    const [item] = await apply([service]);
    await quoteAndCollect(item.id);
    await inspected(item.id);
    const quote = await sell.quoteItem(staff, item.id, { stage: "FINAL", price: 10005 });
    await sell.decideQuote(seller, item.id, quote.id, "ACCEPTED");
    if (service === "BUYBACK") await sell.acquisition(admin, item.id, { amount: quote.price, reference: key() });
    await sell.admit(staff, item.id, location);
    return sell.updateListing(staff, item.id, listingInput);
  }
  const checkout = (actor: Actor, listingId: string) => buy.checkout(actor, { submissionKey: key(), listingIds: [listingId], kind: "COLLECTION", slotId: collectionSlot });

  it("stores a seller-entered type and requires an existing category", async () => {
    const [item] = await apply(["CONSIGN"]);
    expect(item).toMatchObject({ categoryId, typeName: "显示器" });
    const submissionKey = key();
    await expect(sell.submitSale(seller, submissionKey, [{
      data: { ...itemInput, service: "CONSIGN", categoryId: key(), typeName: "显示器" },
      photos: [{ id: key(), mime: "image/webp" }]
    }])).rejects.toThrow("invalid");
    expect(await db.saleRequest.count({ where: { submissionKey } })).toBe(0);
  });

  it("starts the 180-day clock only at publication and converts the accepted final quote to a single 40% payable", async () => {
    const sale = await sell.submitSale(seller, key(), [{
      data: { ...itemInput, service: "CONSIGN", categoryId, typeName: "时限测试" },
      photos: [{ id: key(), mime: "image/webp" }]
    }], consignmentPolicyVersion);
    const item = await db.item.findFirstOrThrow({ where: { requestId: sale.id } });
    await quoteAndCollect(item.id);
    await inspected(item.id);
    const final = await sell.quoteItem(staff, item.id, { stage: "FINAL", price: 10005, durationDays: 5 });
    await sell.decideQuote(seller, item.id, final.id, "ACCEPTED");
    await sell.admit(staff, item.id, location);
    const contract = await db.consignment.findUniqueOrThrow({ where: { itemId: item.id } });
    expect(contract.firstPublishedAt).toBeNull();
    await sell.updateListing(staff, item.id, { ...listingInput, state: "DRAFT" });
    const listing = await sell.updateListing(staff, item.id, listingInput);
    const published = await db.consignment.findUniqueOrThrow({ where: { id: contract.id } });
    expect(+published.expiresAt - +published.firstPublishedAt!).toBe(180 * 86400000);
    const order = await checkout(buyer, listing.id);
    await db.consignment.update({ where: { id: contract.id }, data: { startsAt: new Date("2025-01-01Z"), expiresAt: past() } });
    await buy.processDeadlines(null);
    expect(await db.expiryTask.count({ where: { consignmentId: contract.id } })).toBe(0);
    await buy.cancelOrder(buyer, order.id);
    await buy.processDeadlines(null);
    await buy.processDeadlines(null);
    const task = await db.expiryTask.findUniqueOrThrow({ where: { consignmentId: contract.id } });
    expect(task.automaticAmount).toBe(4002);
    expect(task.automaticAmount).toBe(autoBuybackFen(final.price));
    expect(await db.acquisition.count({ where: { itemId: item.id } })).toBe(0);
    const reference = key();
    await buy.payAutomaticBuyback(admin, task.id, reference);
    await buy.payAutomaticBuyback(admin, task.id, reference);
    expect(await db.acquisition.count({ where: { itemId: item.id, amount: 4002 } })).toBe(1);
  });

  it("supports an agreed clearance lot with home pickup and exact quantity verification", async () => {
    const submitKey = key();
    const photo = { id: key(), mime: "image/webp" };
    const raw = { categoryId, typeName: "衣架", titleZh: "宿舍衣架", quantity: 4, condition: "GOOD", expectedPrice: 1900 };
    await sell.submitClearance(seller, submitKey, raw, photo);
    const item = await db.item.findFirstOrThrow({ where: { request: { submissionKey: submitKey } } });
    const quote = await sell.quoteItem(staff, item.id, { stage: "PRELIMINARY", price: 1200 });
    const home = await db.slot.create({ data: { purpose: "PICKUP_HOME", point: key(), startsAt: future(), capacity: 2 } });
    await expect(sell.bookPickup(seller, { slotId: home.id, itemIds: [item.id], contact: "demo", address: "campus" })).rejects.toThrow();
    await sell.decideQuote(seller, item.id, quote.id, "ACCEPTED");
    await expect(sell.bookPickup(seller, { slotId: pickupSlot, itemIds: [item.id], contact: "demo" })).rejects.toThrow("slot");
    const pickup = await sell.bookPickup(seller, { slotId: home.id, itemIds: [item.id], contact: "demo", address: "campus" });
    await sell.pickupAction(staff, pickup.id, "COMPLETED", [item.id]);
    await expect(sell.inspect(staff, item.id, { result: "PASS", counted: 3, defects: "" })).rejects.toThrow("clearanceCount");
    await sell.inspect(staff, item.id, { result: "PASS", counted: 4, defects: "" });
    await sell.acquisition(admin, item.id, { amount: 1200, reference: key() });
    await sell.admit(staff, item.id, location);
    expect((await db.inventory.findUniqueOrThrow({ where: { itemId: item.id } })).owner).toBe("EXITBOX");
    const removeKey = key();
    await sell.submitClearance(seller, removeKey, raw, { id: key(), mime: photo.mime });
    const removable = await db.item.findFirstOrThrow({ where: { request: { submissionKey: removeKey } } });
    await sell.withdrawClearance(seller, removable.id);
    expect((await db.item.findUniqueOrThrow({ where: { id: removable.id } })).withdrawnAt).toBeTruthy();
  });

  it("completes consignment, enforces ownership and immutable quote versions, and settles once", async () => {
    const [item] = await apply(["CONSIGN"]);
    await quoteAndCollect(item.id);
    await expect(sell.updateListing(staff, item.id, listingInput)).rejects.toThrow();
    await inspected(item.id);
    const firstFinal = await sell.quoteItem(staff, item.id, { stage: "FINAL", price: 9999, minimum: 8000, adjustment: "Wear" });
    await expect(sell.decideQuote(other, item.id, firstFinal.id, "ACCEPTED")).rejects.toThrow("forbidden");
    await sell.decideQuote(seller, item.id, firstFinal.id, "ACCEPTED");
    const final = await sell.quoteItem(staff, item.id, { stage: "FINAL", price: 10005, minimum: 8000, fee: 5, adjustment: "Updated assessment" });
    await expect(sell.admit(staff, item.id, location)).rejects.toThrow();
    await sell.decideQuote(seller, item.id, final.id, "ACCEPTED");
    await sell.admit(staff, item.id, location);
    expect(await db.quoteDecision.count({ where: { quote: { itemId: item.id, stage: "FINAL" } } })).toBe(2);
    const listing = await sell.updateListing(staff, item.id, listingInput);
    await buy.membership(buyer, listing.id, "cart", true);
    expect(await db.hold.count({ where: { inventoryId: listing.inventoryId } })).toBe(0);
    const order = await checkout(buyer, listing.id);
    await expect(buy.paymentEvidence(other, order.id, { id: key(), mime: "image/webp" })).rejects.toThrow("forbidden");
    await buy.paymentEvidence(buyer, order.id, { id: key(), mime: "image/webp" });
    expect(await db.payment.count({ where: { orderId: order.id } })).toBe(0);
    const payment = { amount: listing.price, reference: key() };
    await expect(buy.verifyPayment(staff, order.id, payment)).rejects.toThrow("forbidden");
    await buy.verifyPayment(admin, order.id, payment);
    await buy.verifyPayment(admin, order.id, payment);
    expect(await db.payment.count({ where: { orderId: order.id } })).toBe(1);
    expect((await db.inventory.findUniqueOrThrow({ where: { id: listing.inventoryId } })).custody).toBe("STORED");
    await expect(checkout(other, listing.id)).rejects.toThrow("conflict");
    const fulfillment = await db.fulfillment.findUniqueOrThrow({ where: { orderId: order.id } });
    await buy.fulfill(staff, order.id, { outcome: "COMPLETED", reference: fulfillment.reference });
    const settlement = await db.settlement.findFirstOrThrow({ where: { orderLine: { orderId: order.id } } });
    expect(settlement.amount).toBe(7999);
    const reference = key();
    await buy.afterSales(buyer, order.id, "Issue reported", false);
    await expect(buy.settle(admin, settlement.id, reference)).rejects.toThrow("afterSaleOpen");
    await buy.afterSales(admin, order.id, "Issue resolved", true);
    await buy.settle(admin, settlement.id, reference);
    await buy.settle(admin, settlement.id, reference);
    expect(await db.settlement.count({ where: { orderLine: { orderId: order.id } } })).toBe(1);
    const movements = await db.movement.findMany({ where: { inventoryId: listing.inventoryId }, orderBy: { createdAt: "asc" } });
    expect(movements.map(row => row.kind)).toEqual(["HANDOVER", "ADMISSION", "FULFILLMENT"]);
  });

  it("supports mixed independent outcomes and Quick Exit ownership transfer only after payment", async () => {
    const items = await apply(["CONSIGN", "BUYBACK"]);
    const rejected = items.find(row => row.service === "CONSIGN")!;
    const accepted = items.find(row => row.service === "BUYBACK")!;
    const quote = await sell.quoteItem(staff, rejected.id, { stage: "PRELIMINARY", price: 100 });
    await sell.decideQuote(seller, rejected.id, quote.id, "REJECTED");
    await expect(sell.bookPickup(seller, { slotId: pickupSlot, itemIds: [rejected.id], contact: "Test" })).rejects.toThrow();
    await quoteAndCollect(accepted.id);
    await inspected(accepted.id);
    const final = await sell.quoteItem(staff, accepted.id, { stage: "FINAL", price: 5000, adjustment: "Condition" });
    await sell.decideQuote(seller, accepted.id, final.id, "ACCEPTED");
    await expect(sell.admit(staff, accepted.id, location)).rejects.toThrow();
    const payment = { amount: 5000, reference: key() };
    await expect(sell.acquisition(staff, accepted.id, payment)).rejects.toThrow("forbidden");
    await sell.acquisition(admin, accepted.id, payment);
    await sell.admit(staff, accepted.id, location);
    const listing = await sell.updateListing(staff, accepted.id, listingInput);
    const order = await checkout(buyer, listing.id);
    await buy.verifyPayment(admin, order.id, { amount: listing.price, reference: key() });
    const fulfillment = await db.fulfillment.findUniqueOrThrow({ where: { orderId: order.id } });
    await buy.fulfill(staff, order.id, { outcome: "COMPLETED", reference: fulfillment.reference });
    expect(await db.settlement.count({ where: { orderLine: { orderId: order.id } } })).toBe(0);
  });

  it("keeps failed inspections in quarantine and blocks admission and listing", async () => {
    const [item] = await apply(["CONSIGN"]);
    await quoteAndCollect(item.id);
    await inspected(item.id, "FAIL");
    await expect(sell.quoteItem(staff, item.id, { stage: "FINAL", price: 10005 })).rejects.toThrow();
    await expect(sell.admit(staff, item.id, location)).rejects.toThrow();
    await expect(sell.updateListing(staff, item.id, listingInput)).rejects.toThrow();
    const row = await db.inventory.findUniqueOrThrow({ where: { itemId: item.id } });
    expect(row.custody).toBe("TEMPORARY");
    expect(await db.listing.count({ where: { inventoryId: row.id, ...buy.available() } })).toBe(0);
  });

  it("permits only one concurrent reservation and releases expired holds", async () => {
    const listing = await stock();
    const contenders = await Promise.allSettled([checkout(buyer, listing.id), checkout(other, listing.id)]);
    expect(contenders.filter(row => row.status === "fulfilled")).toHaveLength(1);
    expect(contenders.filter(row => row.status === "rejected")).toHaveLength(1);
    const hold = await db.hold.findUniqueOrThrow({ where: { inventoryId: listing.inventoryId } });
    await db.order.update({ where: { id: hold.orderId }, data: { expiresAt: past() } });
    const replacement = await checkout(buyer, listing.id);
    expect(replacement.id).not.toBe(hold.orderId);
    expect((await db.order.findUniqueOrThrow({ where: { id: hold.orderId } })).state).toBe("EXPIRED");
  });

  it("requires delivery acceptance before payment and restores eligible stock after confirmed refund", async () => {
    const listing = await stock();
    const order = await buy.checkout(buyer, { submissionKey: key(), listingIds: [listing.id], kind: "DELIVERY", slotId: deliverySlot, address: "Test address" });
    const payment = { amount: listing.price + 250, reference: key() };
    await expect(buy.verifyPayment(admin, order.id, payment)).rejects.toThrow();
    await buy.delivery(staff, order.id, { quotedFee: 250, slotId: deliverySlot }, false);
    await expect(buy.delivery(other, order.id, { fee: 250, slotId: deliverySlot }, true)).rejects.toThrow("forbidden");
    await expect(buy.delivery(buyer, order.id, { fee: 150, slotId: deliverySlot }, true)).rejects.toThrow();
    await buy.delivery(buyer, order.id, { fee: 250, slotId: deliverySlot }, true);
    await buy.verifyPayment(admin, order.id, payment);
    await buy.cancelOrder(buyer, order.id);
    await expect(checkout(other, listing.id)).rejects.toThrow("conflict");
    await buy.refund(admin, order.id, { amount: payment.amount, reference: key(), reason: "Fixture refund" });
    expect((await checkout(other, listing.id)).state).toBe("OPEN");
  });

  it("blocks expired consignments, preserves earlier commitments and creates a notification without buying back", async () => {
    const listing = await stock();
    const order = await checkout(buyer, listing.id);
    const inventory = await db.inventory.findUniqueOrThrow({ where: { id: listing.inventoryId } });
    const contract = await db.consignment.update({ where: { itemId: inventory.itemId }, data: { startsAt: new Date("2025-01-01Z"), expiresAt: past() } });
    await buy.sweep(admin);
    expect(await db.expiryTask.count({ where: { consignmentId: contract.id } })).toBe(1);
    expect(await db.notification.count({ where: { subjectId: inventory.itemId, code: "expiredContract" } })).toBe(1);
    expect(await db.acquisition.count({ where: { itemId: inventory.itemId } })).toBe(0);
    expect(await db.listing.count({ where: { ...buy.available(), id: listing.id } })).toBe(0);
    await buy.verifyPayment(admin, order.id, { amount: listing.price, reference: key() });
  });

  it("builds a fallback dorm plan only from available inventory and computes totals on the server", async () => {
    const listing = await stock("BUYBACK");
    const saved = await plan(buyer, { budget: 11000, needs: "Fixture needs" });
    const result = saved.result as { ids: string[]; total: number; remaining: number; assisted: boolean };
    expect(result.ids.length).toBeGreaterThan(0);
    const rows = await db.listing.findMany({ where: { ...buy.available(), id: { in: result.ids } } });
    expect(rows.length).toBe(result.ids.length);
    expect(result.total).toBe(rows.reduce((sum, row) => sum + row.price, 0));
    expect(result.remaining).toBe(11000 - result.total);
    expect(result.assisted).toBe(false);
    expect((await db.listing.findUniqueOrThrow({ where: { id: listing.id } })).price).toBe(listingInput.price);
  });

  it("validates vision output and falls back when the provider returns an error", async () => {
    vi.stubEnv("AI_ENABLED", "true");
    vi.stubEnv("AI_PROVIDER", "zhipu");
    vi.stubEnv("ZHIPU_API_KEY", "mock-only");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({
      titleZh: "测试", titleEn: "Test", descriptionZh: "", descriptionEn: "", categoryId: "nonexistent", typeName: "显示器",
      brand: null, model: null, attributes: [], defects: [], missing: [], confirm: [], price: 17
    }) } }] }))).mockImplementation(async () => new Response("", { status: 401 })));
    try {
      const output = await snapAndSell(other, Buffer.from("test buffer"));
      expect(output.result.categoryName).toBeNull();
      expect(output.result.typeName).toBe("显示器");
      expect(output.result).not.toHaveProperty("price");
      const saved = await plan(other, { budget: 11000, needs: "Provider failure fixture" });
      expect(saved.result).toMatchObject({ assisted: false });
      expect(await db.aiRecord.count({ where: { userId: other.id, status: "ERROR:aiAuth", feature: "dorm" } })).toBe(1);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});
