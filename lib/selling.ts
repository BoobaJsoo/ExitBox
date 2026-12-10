import { z } from "zod";
import type { Actor } from "./auth";
import { role } from "./auth";
import { db, serial, type Tx } from "./db";
import { addTime, amount, commission, days, date, hours, id, positive, requireThat, short, text } from "./rules";
import { autoBuybackDays, consignmentPolicyVersion } from "./policies";

export const settingsSchema = z.object({
  commissionBps: z.coerce.number().int().min(0).max(10000),
  consignmentDays: z.coerce.number().int().min(1).max(730),
  guaranteeEnabled: z.boolean(),
  quoteHours: z.coerce.number().int().min(1).max(720),
  holdHours: z.coerce.number().int().min(1).max(168),
  advanceDays: z.coerce.number().int().min(1).max(365),
  graceDays: z.coerce.number().int().min(1).max(30),
  paymentInstructions: text
});
export const defaults = {
  commissionBps: 2000, consignmentDays: 180, guaranteeEnabled: false,
  quoteHours: 72, holdHours: 24, advanceDays: 60, graceDays: 7, paymentInstructions: ""
};
export async function settings(tx: Tx = db) {
  const record = await tx.setting.findUnique({ where: { key: "operations" } });
  return record ? settingsSchema.parse(record.value) : defaults;
}
export function audit(tx: Tx, actor: Actor | null, action: string, entityId: string, detail?: Record<string, string | number>) {
  return tx.audit.create({ data: { actorId: actor?.id, action, entityId, detail } });
}
const staff = (actor: Actor) => role(actor, "STAFF", "ADMIN");
const customer = (actor: Actor) => role(actor, "CUSTOMER");
export const optional = <T extends z.ZodType>(schema: T) => z.preprocess(value => value === "" ? undefined : value, schema.optional());
export const itemSchema = z.object({
  categoryId: id, typeName: short, service: z.enum(["CONSIGN", "BUYBACK"]), titleZh: short, titleEn: optional(short),
  condition: z.enum(["LIKE_NEW", "GOOD", "FAIR"]), defects: text.default(""),
  descriptionZh: text.default(""), descriptionEn: text.default(""), brand: optional(short),
  model: optional(short), specifications: optional(text), originalPrice: optional(amount),
  purchaseDate: optional(date), usageMonths: optional(z.coerce.number().int().min(0).max(1200)),
  expectedPrice: optional(amount)
});
export type StoredAsset = { id: string; mime: string };
export async function submitSale(actor: Actor, key: string, items: { data: z.input<typeof itemSchema>; photos: StoredAsset[]; receipt?: StoredAsset }[], termsVersion?: string) {
  customer(actor);
  id.parse(key);
  requireThat(items.length >= 1 && items.length <= 5, "items");
  return serial(async tx => {
    const previous = await tx.saleRequest.findUnique({ where: { sellerId_submissionKey: { sellerId: actor.id, submissionKey: key } } });
    if (previous) return { id: previous.id, created: false };
    const policy = termsVersion === consignmentPolicyVersion;
    const request = await tx.saleRequest.create({ data: {
      sellerId: actor.id, submissionKey: key, demo: actor.demo,
      ...(policy ? { termsVersion, termsAcceptedAt: new Date() } : {})
    } });
    for (const item of items) {
      requireThat(item.photos.length > 0 && item.photos.length <= 4, "image");
      const data = itemSchema.parse(item.data);
      requireThat(await tx.category.count({ where: { id: data.categoryId } }), "invalid");
      const row = await tx.item.create({ data: { ...data, requestId: request.id } });
      await tx.asset.createMany({ data: [
        ...item.photos.map(photo => ({ ...photo, itemId: row.id, ownerId: actor.id, kind: "ITEM" as const })),
        ...(item.receipt ? [{ ...item.receipt, itemId: row.id, ownerId: actor.id, kind: "RECEIPT" as const }] : [])
      ] });
    }
    await audit(tx, actor, "sale.submitted", request.id);
    return { id: request.id, created: true };
  });
}
export const clearanceSchema = z.object({
  categoryId: id, titleZh: short, typeName: short, brand: optional(short),
  quantity: z.coerce.number().int().min(1).max(99), condition: z.enum(["NEW", "GOOD"]),
  bestBefore: optional(date), expectedPrice: positive
});
export async function submitClearance(actor: Actor, submissionKey: string, raw: unknown, photo: StoredAsset) {
  customer(actor);
  const { bestBefore, ...values } = clearanceSchema.parse(raw);
  const expiry = bestBefore ? addTime(bestBefore, days(1)) : null;
  requireThat(!expiry || expiry > new Date(), "clearanceExpired");
  return serial(async tx => {
    const existing = await tx.saleRequest.findUnique({ where: { sellerId_submissionKey: { sellerId: actor.id, submissionKey } } });
    if (existing) return { created: false };
    requireThat(await tx.category.count({ where: { id: values.categoryId } }), "invalid");
    const request = await tx.saleRequest.create({ data: { sellerId: actor.id, submissionKey, demo: actor.demo } });
    const item = await tx.item.create({ data: { ...values, service: "BUYBACK", requestId: request.id, bestBefore: expiry } });
    await tx.asset.create({ data: { ...photo, kind: "ITEM", ownerId: actor.id, itemId: item.id } });
    await audit(tx, actor, "clearance.submitted", item.id);
    return { created: true };
  });
}
export async function withdrawClearance(actor: Actor, itemId: string) {
  customer(actor);
  await serial(async tx => {
    const { item } = await context(tx, itemId);
    requireThat(item.request.sellerId === actor.id && item.quantity !== null, "forbidden");
    if (item.withdrawnAt) return;
    requireThat(!item.inventoryByitem && !await tx.pickupItem.count({ where: { itemId, pickup: { status: "BOOKED" } } }));
    await tx.item.update({ where: { id: itemId }, data: { withdrawnAt: new Date() } });
    await audit(tx, actor, "clearance.withdrawn", itemId);
  });
}

async function context(tx: Tx, itemId: string) {
  const item = await tx.item.findUnique({ where: { id: itemId }, include: {
    request: true, inventoryByitem: true, consignmentByitem: true, acquisitionByitem: true,
    quoteByitem: { orderBy: { version: "desc" }, take: 1, include: { quoteDecisionByquote: true } },
    inspectionByitem: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1 }
  } });
  requireThat(item, "missing");
  return { item, quote: item.quoteByitem[0], inspection: item.inspectionByitem[0] };
}
const quoteSchema = z.object({
  stage: z.enum(["PRELIMINARY", "FINAL"]), price: positive, commissionBps: optional(settingsSchema.shape.commissionBps),
  durationDays: optional(settingsSchema.shape.consignmentDays), minimum: optional(positive),
  fee: optional(amount), guarantee: optional(positive), expiryMethod: z.enum(["RETURN", "EXTEND", "DONATE", "BUYBACK"]).default("RETURN"),
  notes: text.default(""), adjustment: text.default("")
});
export async function quoteItem(actor: Actor, itemId: string, data: unknown) {
  staff(actor);
  const input = quoteSchema.parse(data);
  return serial(async tx => {
    const { item, quote, inspection } = await context(tx, itemId);
    requireThat(item.review !== "REJECTED" && !item.withdrawnAt && !item.consignmentByitem && !item.acquisitionByitem);
    requireThat(!item.bestBefore || item.bestBefore > new Date(), "clearanceExpired");
    if (item.quantity !== null) requireThat(input.stage === "PRELIMINARY" && !await tx.pickupItem.count({
      where: { itemId, pickup: { status: "BOOKED" } }
    }));
    if (input.stage === "FINAL") {
      requireThat(inspection?.result === "PASS" && item.inventoryByitem?.custody === "TEMPORARY" && quote);
      if (quote.price !== input.price) requireThat(input.adjustment.trim(), "adjustment");
    } else {
      requireThat(!item.inventoryByitem && quote?.stage !== "FINAL");
    }
    const cfg = await settings(tx);
    const consignment = item.service === "CONSIGN";
    const commissionBps = consignment ? input.commissionBps ?? cfg.commissionBps : 0;
    const minimum = consignment ? input.minimum ?? input.price : 0;
    const fee = consignment ? input.fee ?? 0 : 0;
    const guarantee = consignment && !item.request.termsAcceptedAt ? input.guarantee : undefined;
    const expiryMethod = consignment && !item.request.termsAcceptedAt ? input.expiryMethod : "RETURN";
    requireThat(!guarantee || cfg.guaranteeEnabled);
    requireThat(expiryMethod !== "BUYBACK" || guarantee);
    requireThat(minimum <= input.price && minimum - commission(minimum, commissionBps) >= fee);
    const row = await tx.quote.create({ data: {
      itemId, staffId: actor.id, version: (quote?.version ?? 0) + 1,
      stage: input.stage, price: input.price, commissionBps, minimum, fee, guarantee, expiryMethod,
      durationDays: consignment ? item.request.termsAcceptedAt ? autoBuybackDays : input.durationDays ?? cfg.consignmentDays : 0,
      notes: input.notes, adjustment: input.adjustment, validUntil: addTime(new Date(), hours(cfg.quoteHours))
    } });
    await tx.item.update({ where: { id: itemId }, data: { review: "REVIEWING" } });
    await tx.notification.create({ data: { userId: item.request.sellerId, code: item.quantity === null ? "newQuote" : "clearanceQuote", subjectId: itemId } });
    await audit(tx, actor, "quote.issued", itemId, { version: row.version });
    return row;
  });
}
export async function decideQuote(actor: Actor, itemId: string, quoteId: string, decision: "ACCEPTED" | "REJECTED") {
  customer(actor);
  return serial(async tx => {
    const { item, quote } = await context(tx, itemId);
    requireThat(item.request.sellerId === actor.id, "forbidden");
    requireThat(item.review !== "REJECTED" && !item.withdrawnAt && quote?.id === quoteId && quote.validUntil > new Date());
    requireThat(!item.bestBefore || item.bestBefore > new Date(), "clearanceExpired");
    if (quote.quoteDecisionByquote?.decision === decision) return;
    requireThat(!quote.quoteDecisionByquote);
    await tx.quoteDecision.create({ data: { sellerId: actor.id, quoteId, decision } });
    await audit(tx, actor, "quote." + decision.toLowerCase(), itemId, { version: quote.version });
  });
}
export async function renewal(actor: Actor, itemId: string, raw: unknown, activate: boolean) {
  role(actor, "ADMIN");
  await serial(async tx => {
    const { item, quote } = await context(tx, itemId);
    const contract = item.consignmentByitem;
    requireThat(!item.request.termsAcceptedAt);
    const stock = item.inventoryByitem;
    requireThat(contract?.state === "EXPIRED" && stock?.custody === "STORED" && stock.owner === "SELLER" && stock.health === "OK");
    requireThat(!await tx.hold.count({ where: { inventoryId: stock.id } }), "conflict");
    const previous = await tx.quote.findUniqueOrThrow({ where: { id: contract.quoteId } });
    if (activate) {
      requireThat(quote && quote.id !== previous.id && quote.stage === "FINAL" && quote.quoteDecisionByquote?.decision === "ACCEPTED");
      const startsAt = new Date();
      await tx.consignment.update({ where: { id: contract.id }, data: {
        quoteId: quote.id, startsAt, expiresAt: addTime(startsAt, days(quote.durationDays)), state: "ACTIVE"
      } });
      await tx.expiryTask.updateMany({ where: { consignmentId: contract.id, resolvedAt: null }, data: { resolution: "EXTEND", resolvedAt: startsAt } });
      await tx.listing.updateMany({ where: { inventoryId: stock.id }, data: { state: "WITHDRAWN" } });
      await audit(tx, actor, "consignment.renewed", contract.id, {
        previousQuoteId: previous.id, previousStartsAt: contract.startsAt.toISOString(), previousExpiresAt: contract.expiresAt.toISOString()
      });
      return;
    }
    const data = z.object({ price: positive, minimum: positive, durationDays: settingsSchema.shape.consignmentDays, notes: short }).parse(raw);
    requireThat(data.minimum <= data.price && data.minimum - commission(data.minimum, previous.commissionBps) >= previous.fee);
    const cfg = await settings(tx);
    const next = await tx.quote.create({ data: {
      ...data, itemId, staffId: actor.id, stage: "FINAL", version: (quote?.version ?? 0) + 1,
      validUntil: addTime(new Date(), hours(cfg.quoteHours)), adjustment: data.notes, commissionBps: previous.commissionBps,
      expiryMethod: previous.expiryMethod, guarantee: previous.guarantee, fee: previous.fee
    } });
    await tx.notification.create({ data: { userId: item.request.sellerId, code: "newQuote", subjectId: itemId } });
    await audit(tx, actor, "consignment.renewal_proposed", itemId, { version: next.version });
  });
}
export async function reviewItem(actor: Actor, itemId: string, data: unknown) {
  staff(actor);
  const { review, note } = z.object({ review: z.enum(["REVIEWING", "NEEDS_INFO", "REJECTED"]), note: short }).parse(data);
  await serial(async tx => {
    const { item, quote } = await context(tx, itemId);
    requireThat(!item.inventoryByitem && quote?.quoteDecisionByquote?.decision !== "ACCEPTED");
    await tx.item.update({ where: { id: itemId }, data: { review, reviewNote: note } });
    await audit(tx, actor, "item." + review.toLowerCase(), itemId);
  });
}
export async function replyToReview(actor: Actor, itemId: string, note: string) {
  customer(actor);
  await serial(async tx => {
    const { item } = await context(tx, itemId);
    requireThat(item.request.sellerId === actor.id && item.review === "NEEDS_INFO", "forbidden");
    await tx.item.update({ where: { id: itemId }, data: { review: "SUBMITTED", descriptionZh: (item.descriptionZh + "\n" + text.parse(note)).slice(0, 3000) } });
    await audit(tx, actor, "item.updated", itemId);
  });
}
export async function slotAvailable(tx: Tx, slotId: string, purpose: string, max?: Date) {
  const slot = await tx.slot.findUnique({ where: { id: slotId } });
  requireThat(slot && slot.purpose === purpose && slot.startsAt > new Date() && (!max || slot.startsAt <= max), "slot");
  const occupied = purpose.startsWith("PICKUP")
    ? await tx.pickup.count({ where: { slotId, status: "BOOKED" } })
    : await tx.fulfillment.count({ where: { slotId, state: "SCHEDULED" } });
  requireThat(occupied < slot.capacity, "capacity");
  return slot;
}
export async function bookPickup(actor: Actor, input: unknown) {
  customer(actor);
  const data = z.object({ slotId: id, itemIds: z.array(id).min(1).max(25),
    contact: short, address: optional(short), notes: optional(text), previousId: optional(id) }).parse(input);
  return serial(async tx => {
    if (data.previousId) {
      const prior = await tx.pickup.findFirst({ where: { id: data.previousId, sellerId: actor.id, status: "BOOKED" } });
      requireThat(prior);
      await tx.pickup.update({ where: { id: prior.id }, data: { status: "CANCELLED" } });
      await audit(tx, actor, "pickup.rescheduled", prior.id);
    }
    const slot = await tx.slot.findUnique({ where: { id: data.slotId } });
    requireThat(slot && ["PICKUP_DROP", "PICKUP_HOME"].includes(slot.purpose), "slot");
    if (slot.purpose === "PICKUP_HOME") requireThat(data.address, "address");
    await slotAvailable(tx, slot.id, slot.purpose);
    for (const itemId of new Set(data.itemIds)) {
      const { item, quote } = await context(tx, itemId);
      requireThat(item.request.sellerId === actor.id, "forbidden");
      requireThat(!item.withdrawnAt);
      if (item.quantity !== null) requireThat(slot.purpose === "PICKUP_HOME", "slot");
      requireThat(!item.bestBefore || slot.startsAt < item.bestBefore, "clearanceExpired");
      requireThat(!item.inventoryByitem && item.review !== "REJECTED" && quote?.stage === "PRELIMINARY" && quote.quoteDecisionByquote?.decision === "ACCEPTED");
      requireThat(!await tx.pickupItem.count({ where: { itemId, pickup: { status: "BOOKED" } } }));
    }
    const booking = await tx.pickup.create({ data: {
      slotId: slot.id, sellerId: actor.id, contact: data.contact, address: data.address, notes: data.notes,
      pickupItemBypickup: { create: [...new Set(data.itemIds)].map(itemId => ({ itemId })) }
    } });
    await audit(tx, actor, "pickup.booked", booking.id);
    return booking;
  });
}
export async function pickupAction(actor: Actor, pickupId: string, command: string, collected: string[] = [], staffId?: string) {
  return serial(async tx => {
    const pickup = await tx.pickup.findUnique({ where: { id: pickupId }, include: { pickupItemBypickup: true } });
    requireThat(pickup?.status === "BOOKED");
    if (actor.role === "CUSTOMER") requireThat(actor.id === pickup.sellerId && command === "CANCELLED", "forbidden");
    if (command === "ASSIGN") {
      staff(actor);
      const assigned = await tx.user.findFirst({ where: { id: staffId || actor.id, role: { in: ["STAFF", "ADMIN"] }, disabled: false } });
      requireThat(assigned);
      await tx.pickup.update({ where: { id: pickupId }, data: { staffId: assigned.id } });
    } else {
      const status = z.enum(["CANCELLED", "FAILED", "COMPLETED"]).parse(command);
      if (status === "COMPLETED") {
        requireThat(collected.length > 0);
        for (const itemId of new Set(collected)) {
          const line = pickup.pickupItemBypickup.find(row => row.itemId === itemId);
          requireThat(line);
          const { item, quote } = await context(tx, itemId);
          requireThat(item.review !== "REJECTED" && !item.withdrawnAt && quote?.stage === "PRELIMINARY" && quote.quoteDecisionByquote?.decision === "ACCEPTED");
          requireThat(!item.bestBefore || item.bestBefore > new Date(), "clearanceExpired");
          await tx.pickupItem.update({ where: { id: line.id }, data: { collected: true } });
          const inventory = await tx.inventory.create({ data: { itemId } });
          await tx.movement.create({ data: { inventoryId: inventory.id, staffId: actor.id, kind: "HANDOVER" } });
        }
      }
      await tx.pickup.update({ where: { id: pickupId }, data: { status } });
    }
    await audit(tx, actor, "pickup." + command.toLowerCase(), pickupId);
  });
}
export async function inspect(actor: Actor, itemId: string, raw: unknown, photos: StoredAsset[] = []) {
  staff(actor);
  const schema = z.object({ result: z.enum(["PASS", "FAIL"]), identity: short,
    brand: optional(short), model: optional(short), condition: z.enum(["LIKE_NEW", "GOOD", "FAIR"]),
    defects: text, functionTests: short });
  await serial(async tx => {
    const { item, quote } = await context(tx, itemId);
    requireThat(item.inventoryByitem?.custody === "TEMPORARY" && quote?.stage === "PRELIMINARY" && !item.acquisitionByitem);
    const clearance = item.quantity !== null ? z.object({
      result: z.enum(["PASS", "FAIL"]), counted: z.coerce.number().int().min(0).max(99), defects: text
    }).parse(raw) : null;
    if (clearance?.result === "PASS") {
      requireThat(clearance.counted === item.quantity, "clearanceCount");
      requireThat(!item.bestBefore || item.bestBefore > new Date(), "clearanceExpired");
    }
    const data = clearance ? {
      result: clearance.result, identity: item.titleZh, condition: item.condition, defects: clearance.defects,
      functionTests: "Counted: " + clearance.counted + "/" + item.quantity
    } : schema.parse(raw);
    const result = await tx.inspection.create({ data: { ...data, staffId: actor.id, itemId } });
    if (photos.length) await tx.asset.createMany({ data: photos.map(photo => ({ ...photo, itemId, ownerId: actor.id, kind: "INSPECTION" })) });
    await audit(tx, actor, "inspection." + data.result.toLowerCase(), itemId, { inspectionId: result.id });
  });
}
export async function acquisition(actor: Actor, itemId: string, raw: unknown) {
  role(actor, "ADMIN");
  const data = z.object({ amount: positive, reference: short }).parse(raw);
  await serial(async tx => {
    const { item, quote, inspection } = await context(tx, itemId);
    const existing = item.acquisitionByitem;
    if (existing) {
      requireThat(existing.amount === data.amount && existing.reference === data.reference);
      return;
    }
    requireThat(item.service === "BUYBACK" && item.inventoryByitem?.custody === "TEMPORARY" && inspection?.result === "PASS");
    requireThat(quote?.stage === (item.quantity === null ? "FINAL" : "PRELIMINARY") && quote.quoteDecisionByquote?.decision === "ACCEPTED" && quote.price === data.amount);
    await tx.acquisition.create({ data: { ...data, itemId, quoteId: quote.id, adminId: actor.id, kind: "QUICK_EXIT" } });
    await tx.inventory.update({ where: { id: item.inventoryByitem.id }, data: { owner: "EXITBOX" } });
    await audit(tx, actor, "acquisition.confirmed", itemId, { amount: data.amount });
  });
}
export async function locationWithRoom(tx: Tx, locationId: string) {
  const location = await tx.location.findUnique({ where: { id: locationId } });
  requireThat(location, "missing");
  requireThat(await tx.inventory.count({ where: { locationId, custody: "STORED" } }) < location.capacity, "capacity");
  return location;
}
export async function admit(actor: Actor, itemId: string, locationId: string) {
  staff(actor);
  await serial(async tx => {
    const { item, quote, inspection } = await context(tx, itemId);
    const stock = item.inventoryByitem;
    requireThat(stock?.custody === "TEMPORARY" && stock.health === "OK" && inspection?.result === "PASS");
    requireThat(quote?.stage === (item.quantity === null ? "FINAL" : "PRELIMINARY") && quote.quoteDecisionByquote?.decision === "ACCEPTED");
    await locationWithRoom(tx, locationId);
    if (item.service === "BUYBACK") requireThat(item.acquisitionByitem && stock.owner === "EXITBOX");
    else {
      const startsAt = new Date();
      await tx.consignment.create({ data: { itemId, quoteId: quote.id, startsAt, expiresAt: addTime(startsAt, days(quote.durationDays)) } });
    }
    await tx.inventory.update({ where: { id: stock.id }, data: { custody: "STORED", locationId } });
    await tx.movement.create({ data: { inventoryId: stock.id, staffId: actor.id, toId: locationId, kind: "ADMISSION" } });
    await audit(tx, actor, "inventory.admitted", stock.id);
  });
}
export async function updateListing(actor: Actor, itemId: string, raw: unknown) {
  staff(actor);
  const data = z.object({ titleZh: short, titleEn: short, descriptionZh: text.min(1), descriptionEn: text.min(1),
    price: positive, state: z.enum(["DRAFT", "PUBLISHED", "WITHDRAWN"]) }).parse(raw);
  return serial(async tx => {
    const { item, inspection } = await context(tx, itemId);
    const stock = item.inventoryByitem;
    requireThat(!item.bestBefore || item.bestBefore > new Date(), "clearanceExpired");
    requireThat(stock?.custody === "STORED" && stock.health === "OK" && inspection?.result === "PASS");
    requireThat(!await tx.hold.count({ where: { inventoryId: stock.id } }), "conflict");
    if (stock.owner === "SELLER") {
      const contract = item.consignmentByitem;
      requireThat(contract?.state === "ACTIVE" && (contract.expiresAt > new Date() || item.request.termsAcceptedAt && !contract.firstPublishedAt));
      const contractQuote = await tx.quote.findUniqueOrThrow({ where: { id: contract.quoteId } });
      requireThat(data.price >= contractQuote.minimum);
      if (data.state === "PUBLISHED" && item.request.termsAcceptedAt && !contract.firstPublishedAt) {
        const firstPublishedAt = new Date();
        await tx.consignment.update({ where: { id: contract.id }, data: { firstPublishedAt, expiresAt: addTime(firstPublishedAt, days(autoBuybackDays)) } });
      }
    } else requireThat(stock.owner === "EXITBOX" && !await tx.expiryTask.count({
      where: { consignment: { itemId }, automaticAmount: { not: null }, resolvedAt: null }
    }));
    requireThat(await tx.asset.count({ where: { itemId, kind: { in: ["ITEM", "INSPECTION"] } } }) > 0, "image");
    const fields = { ...data, defects: inspection.defects, condition: inspection.condition, demo: item.request.demo };
    const previous = await tx.listing.findUnique({ where: { inventoryId: stock.id } });
    const listing = await tx.listing.upsert({ where: { inventoryId: stock.id }, create: { ...fields, inventoryId: stock.id }, update: fields });
    if (previous?.price !== data.price) await tx.listingPrice.create({ data: { listingId: listing.id, staffId: actor.id, price: data.price } });
    await audit(tx, actor, "listing." + data.state.toLowerCase(), listing.id);
    return listing;
  });
}
export async function moveInventory(actor: Actor, inventoryId: string, raw: unknown) {
  staff(actor);
  const { kind, locationId, note } = z.object({
    kind: z.enum(["TRANSFER", "DAMAGED", "MISSING", "RETURN_TEMPORARY"]), locationId: optional(id), note: short
  }).parse(raw);
  return serial(async tx => {
    const stock = await tx.inventory.findUnique({ where: { id: inventoryId } });
    requireThat(stock && !["OUT", "MISSING"].includes(stock.custody));
    const hold = await tx.hold.findUnique({ where: { inventoryId }, include: { order: true } });
    if (hold && kind !== "TRANSFER") {
      requireThat(hold.order.state === "OPEN" || hold.order.state === "PAID");
      const paid = hold.order.state === "PAID";
      await tx.order.update({ where: { id: hold.orderId }, data: { state: paid ? "REFUND_PENDING" : "CANCELLED" } });
      if (!paid) await tx.hold.deleteMany({ where: { orderId: hold.orderId } });
      await tx.fulfillment.updateMany({ where: { orderId: hold.orderId }, data: { state: "FAILED" } });
      await audit(tx, actor, paid ? "order.refund_requested" : "order.cancelled", hold.orderId);
    }
    if (kind === "TRANSFER") {
      requireThat(locationId && locationId !== stock.locationId && stock.custody === "STORED");
      await locationWithRoom(tx, locationId);
      await tx.inventory.update({ where: { id: inventoryId }, data: { locationId } });
    } else if (kind === "RETURN_TEMPORARY") {
      requireThat(stock.custody === "TEMPORARY" && stock.owner === "SELLER");
      await tx.inventory.update({ where: { id: inventoryId }, data: { custody: "OUT", locationId: null } });
    } else {
      await tx.inventory.update({ where: { id: inventoryId }, data: kind === "DAMAGED" ? { health: "DAMAGED" } : { health: "MISSING", custody: "MISSING", locationId: null } });
      await tx.listing.updateMany({ where: { inventoryId }, data: { state: "WITHDRAWN" } });
    }
    await tx.movement.create({ data: { inventoryId, staffId: actor.id, fromId: stock.locationId, toId: kind === "TRANSFER" ? locationId : kind === "DAMAGED" ? stock.locationId : null, kind, note } });
    await audit(tx, actor, "inventory." + kind.toLowerCase(), inventoryId);
  });
}
