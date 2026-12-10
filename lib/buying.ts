import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { role, type Actor } from "./auth";
import { db, serial, type Tx } from "./db";
import { audit, optional, settings, slotAvailable } from "./selling";
import { addTime, amount, commission, date, days, hours, id, positive, requireThat, short } from "./rules";
import { autoBuybackFen, consignmentPolicyVersion, isCheckoutHour, shanghaiDateTime } from "./policies";

export function available(now = new Date(), allowExpiredHolds = true): Prisma.ListingWhereInput {
  return {
    state: "PUBLISHED",
    inventory: {
      custody: "STORED", health: "OK",
      OR: [
        { holdByinventory: null },
        ...(allowExpiredHolds ? [{ holdByinventory: { order: { state: "OPEN" as const, expiresAt: { lte: now } } } }] : [])
      ],
      AND: [{ item: { OR: [{ bestBefore: null }, { bestBefore: { gt: now } }] } }, { OR: [
        { owner: "EXITBOX" },
        { owner: "SELLER", item: { consignmentByitem: { state: "ACTIVE", expiresAt: { gt: now } } } }
      ] }]
    }
  };
}
export const publicInclude = {
  inventory: { select: { item: { select: { brand: true, model: true, quantity: true,
    category: true, request: { select: { submissionKey: true } },
    assetByitem: { where: { kind: { in: ["ITEM", "INSPECTION"] } }, select: { id: true, kind: true }, orderBy: { createdAt: "asc" } }
  } } } }
} satisfies Prisma.ListingInclude;

export async function expireOrders(tx: Tx, now: Date) {
  const expired = await tx.order.findMany({ where: { state: "OPEN", expiresAt: { lte: now } }, select: { id: true } });
  for (const { id } of expired) {
    await tx.order.update({ where: { id }, data: { state: "EXPIRED" } });
    await tx.hold.deleteMany({ where: { orderId: id } });
    await tx.fulfillment.updateMany({ where: { orderId: id }, data: { state: "FAILED" } });
    await audit(tx, null, "order.expired", id);
  }
}
export async function sweep(actor: Actor) {
  role(actor, "ADMIN");
  await processDeadlines(actor);
}
export async function processDeadlines(actor: Actor | null) {
  await serial(async tx => {
    const now = new Date();
    await expireOrders(tx, now);
    const contracts = await tx.consignment.findMany({
      where: {
        expiresAt: { lte: now },
        OR: [
          { state: "ACTIVE", item: { request: { termsVersion: null } } },
          { state: { in: ["ACTIVE", "EXPIRED"] }, firstPublishedAt: { not: null }, item: { request: { termsVersion: consignmentPolicyVersion } } }
        ]
      },
      include: { quote: true, item: { include: { request: true, inventoryByitem: true } } }
    });
    for (const contract of contracts) {
      const stock = contract.item.inventoryByitem;
      if (contract.firstPublishedAt && contract.item.request.termsAcceptedAt) {
        if (!stock || stock.owner !== "SELLER" || stock.custody === "OUT") continue;
        if (await tx.hold.count({ where: { inventoryId: stock.id } })) continue;
        const automaticAmount = autoBuybackFen(contract.quote.price);
        await tx.consignment.update({ where: { id: contract.id }, data: { state: "BOUGHT_BACK" } });
        await tx.inventory.update({ where: { id: stock.id }, data: { owner: "EXITBOX" } });
        await tx.listing.updateMany({ where: { inventoryId: stock.id }, data: { state: "WITHDRAWN" } });
        await tx.expiryTask.upsert({ where: { consignmentId: contract.id }, create: { consignmentId: contract.id, automaticAmount }, update: { automaticAmount } });
        await tx.notification.create({ data: { userId: contract.item.request.sellerId, code: "automaticBuyback", subjectId: contract.itemId } });
        await audit(tx, actor, "consignment.automatic_buyback", contract.id, { amount: automaticAmount });
        continue;
      }
      await tx.consignment.update({ where: { id: contract.id }, data: { state: "EXPIRED" } });
      await tx.expiryTask.upsert({ where: { consignmentId: contract.id }, create: { consignmentId: contract.id }, update: { resolution: null, resolvedAt: null } });
      await tx.notification.create({ data: { userId: contract.item.request.sellerId, code: "expiredContract", subjectId: contract.itemId } });
      await audit(tx, actor, "consignment.expired", contract.id);
    }
    const cfg = await settings(tx);
    const past = await tx.fulfillment.findMany({
      where: { state: "SCHEDULED", order: { state: "PAID" }, slot: { startsAt: { lte: addTime(now, -days(cfg.graceDays)) } } }
    });
    for (const fulfillment of past) {
      await tx.fulfillment.update({ where: { id: fulfillment.id }, data: { state: "FAILED" } });
      await audit(tx, actor, "fulfillment.missed", fulfillment.orderId);
    }
  });
}

export async function payAutomaticBuyback(actor: Actor, taskId: string, reference: string) {
  role(actor, "ADMIN");
  const paymentRef = short.parse(reference);
  await serial(async tx => {
    const task = await tx.expiryTask.findUnique({ where: { id: taskId }, include: { consignment: true } });
    requireThat(task?.automaticAmount && task.consignment.state === "BOUGHT_BACK");
    if (task.resolvedAt) {
      requireThat(await tx.acquisition.count({ where: { itemId: task.consignment.itemId, reference: paymentRef } }));
      return;
    }
    await tx.acquisition.create({ data: {
      itemId: task.consignment.itemId, quoteId: task.consignment.quoteId, adminId: actor.id,
      kind: "GUARANTEE", amount: task.automaticAmount, reference: paymentRef
    } });
    await tx.expiryTask.update({ where: { id: task.id }, data: { resolution: "BUYBACK", resolvedAt: new Date() } });
    await audit(tx, actor, "consignment.automatic_buyback_paid", task.consignmentId, { amount: task.automaticAmount });
  });
}
export async function membership(actor: Actor, listingId: string, kind: "cart" | "favorite", include: boolean) {
  role(actor, "CUSTOMER");
  const where = { userId_listingId: { userId: actor.id, listingId } };
  const data = { userId: actor.id, listingId };
  if (include) requireThat(await db.listing.findFirst({ where: { id: listingId, ...available() }, select: { id: true } }), "conflict");
  if (kind === "cart") {
    if (include) await db.cartItem.upsert({ where, create: data, update: {} });
    else await db.cartItem.deleteMany({ where: data });
  } else if (include) await db.favorite.upsert({ where, create: data, update: {} });
  else await db.favorite.deleteMany({ where: data });
}
export async function checkout(actor: Actor, raw: unknown) {
  role(actor, "CUSTOMER");
  const input = z.object({ submissionKey: id, listingIds: z.array(id).min(1).max(25),
    kind: z.enum(["COLLECTION", "DELIVERY"]), arrivalAt: optional(date),
    slotId: optional(id), address: optional(short), bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()
  }).parse(raw);
  const ids = [...new Set(input.listingIds)];
  try {
    return await serial(async tx => {
      const existing = await tx.order.findUnique({ where: { buyerId_submissionKey: { buyerId: actor.id, submissionKey: input.submissionKey } } });
      if (existing) return existing;
      const now = new Date();
      await expireOrders(tx, now);
      const cfg = await settings(tx);
      const max = addTime(now, days(cfg.advanceDays));
      if (input.bookingDate) {
        const chosen = input.slotId && await tx.slot.findUnique({ where: { id: input.slotId } });
        requireThat(chosen && isCheckoutHour(chosen.startsAt) && shanghaiDateTime(chosen.startsAt).startsWith(input.bookingDate + "T"), "slot");
      }
      requireThat(!input.arrivalAt || (input.arrivalAt <= max && input.arrivalAt >= addTime(now, -days(1))), "slot");
      if (input.kind === "COLLECTION") {
        requireThat(input.slotId, "slot");
        const slot = await slotAvailable(tx, input.slotId, "COLLECTION", max);
        requireThat(!input.arrivalAt || slot.startsAt >= input.arrivalAt, "slot");
      } else {
        requireThat(input.address && input.slotId, "address");
        const requested = await tx.slot.findUnique({ where: { id: input.slotId } });
        requireThat(requested?.purpose === "DELIVERY" && requested.startsAt > now && requested.startsAt <= max
          && (!input.arrivalAt || requested.startsAt >= input.arrivalAt), "slot");
      }
      const listings = await tx.listing.findMany({
        where: { ...available(now, false), id: { in: ids } },
        include: { inventory: { include: { item: { include: { request: true, consignmentByitem: { include: { quote: true } } } } } } },
        orderBy: { id: "asc" }
      });
      requireThat(listings.length === ids.length, "conflict");
      requireThat(listings.every(row => row.demo === actor.demo), "demoMismatch");
      const order = await tx.order.create({ data: {
        buyerId: actor.id, submissionKey: input.submissionKey,
        arrivalAt: input.arrivalAt, expiresAt: addTime(now, hours(cfg.holdHours)), demo: actor.demo,
        subtotal: listings.reduce((sum, line) => sum + line.price, 0),
        fulfillmentByorder: { create: {
          kind: input.kind, state: input.kind === "COLLECTION" ? "SCHEDULED" : "REQUESTED",
          slotId: input.slotId, reference: randomUUID().slice(0, 13).toUpperCase(),
          address: input.kind === "DELIVERY" ? input.address : undefined
        } }
      } });
      for (const listing of listings) {
        requireThat(listing.inventory.item.request.sellerId !== actor.id, "ownItem");
        const c = listing.inventory.owner === "SELLER" ? listing.inventory.item.consignmentByitem : null;
        if (c) requireThat(listing.price >= c.quote.minimum);
        await tx.hold.create({ data: { inventoryId: listing.inventoryId, orderId: order.id } });
        await tx.orderLine.create({ data: {
          orderId: order.id, inventoryId: listing.inventoryId, listingId: listing.id, price: listing.price,
          consignmentId: c?.id, commission: c ? commission(listing.price, c.quote.commissionBps) : 0,
          fee: c?.quote.fee ?? 0
        } });
      }
      await tx.cartItem.deleteMany({ where: { userId: actor.id, listingId: { in: ids } } });
      await audit(tx, actor, "order.created", order.id);
      return order;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) requireThat(false, "conflict");
    throw error;
  }
}
async function orderContext(tx: Tx, orderId: string) {
  const order = await tx.order.findUnique({ where: { id: orderId }, include: {
    fulfillmentByorder: true, paymentByorder: true, refundByorder: true,
    orderLineByorder: { include: { inventory: { include: { item: { include: { request: true } } } }, settlementByorderLine: true } }
  } });
  requireThat(order, "missing");
  return order;
}
export async function paymentEvidence(actor: Actor, orderId: string, asset: { id: string; mime: string }) {
  role(actor, "CUSTOMER");
  await serial(async tx => {
    const order = await orderContext(tx, orderId);
    requireThat(order.buyerId === actor.id, "forbidden");
    requireThat(order.state === "OPEN" && order.expiresAt > new Date() && order.fulfillmentByorder?.state === "SCHEDULED");
    requireThat(await tx.asset.count({ where: { orderId, kind: "PAYMENT" } }) < 5, "capacity");
    await tx.asset.create({ data: { ...asset, ownerId: actor.id, orderId, kind: "PAYMENT" } });
    await audit(tx, actor, "payment.evidence_uploaded", orderId);
  });
}
export async function verifyPayment(actor: Actor, orderId: string, raw: unknown) {
  role(actor, "ADMIN");
  const data = z.object({ amount: z.coerce.number().int().min(1).max(500_000_000), reference: short }).parse(raw);
  await serial(async tx => {
    const order = await orderContext(tx, orderId);
    if (order.paymentByorder) {
      requireThat(order.paymentByorder.reference === data.reference && order.paymentByorder.amount === data.amount);
      return;
    }
    requireThat(order.state === "OPEN" && order.expiresAt > new Date() && order.fulfillmentByorder?.state === "SCHEDULED");
    requireThat(data.amount === order.subtotal + order.deliveryFee, "amount");
    await tx.payment.create({ data: { ...data, orderId, adminId: actor.id } });
    await tx.order.update({ where: { id: orderId }, data: { state: "PAID" } });
    await audit(tx, actor, "payment.verified", orderId, { amount: data.amount });
  });
}
export async function delivery(actor: Actor, orderId: string, raw: unknown, accept: boolean) {
  await serial(async tx => {
    const order = await orderContext(tx, orderId);
    const fulfillment = order.fulfillmentByorder;
    requireThat(order.state === "OPEN" && order.expiresAt > new Date() && fulfillment?.kind === "DELIVERY");
    if (accept) {
      requireThat(actor.id === order.buyerId, "forbidden");
      const accepted = z.object({ fee: amount, slotId: id }).parse(raw);
      requireThat(fulfillment.state === "QUOTED" && fulfillment.quotedFee === accepted.fee && fulfillment.slotId === accepted.slotId);
      await slotAvailable(tx, accepted.slotId, "DELIVERY");
      await tx.order.update({ where: { id: orderId }, data: { deliveryFee: accepted.fee } });
      await tx.fulfillment.update({ where: { id: fulfillment.id }, data: { state: "SCHEDULED" } });
    } else {
      role(actor, "STAFF", "ADMIN");
      requireThat(["REQUESTED", "QUOTED"].includes(fulfillment.state));
      const data = z.object({ quotedFee: amount, slotId: id }).parse(raw);
      const cfg = await settings(tx);
      const slot = await slotAvailable(tx, data.slotId, "DELIVERY", addTime(new Date(), days(cfg.advanceDays)));
      requireThat(!order.arrivalAt || slot.startsAt >= order.arrivalAt, "slot");
      await tx.fulfillment.update({ where: { id: fulfillment.id }, data: { ...data, state: "QUOTED" } });
    }
    await audit(tx, actor, accept ? "delivery.accepted" : "delivery.quoted", orderId);
  });
}
export async function cancelOrder(actor: Actor, orderId: string) {
  await serial(async tx => {
    const order = await orderContext(tx, orderId);
    requireThat(actor.id === order.buyerId || actor.role === "ADMIN", "forbidden");
    if (["CANCELLED", "EXPIRED", "REFUND_PENDING", "REFUNDED"].includes(order.state)) return;
    requireThat(["OPEN", "PAID"].includes(order.state));
    const pending = order.state === "PAID";
    await tx.order.update({ where: { id: orderId }, data: { state: pending ? "REFUND_PENDING" : "CANCELLED" } });
    if (!pending) await tx.hold.deleteMany({ where: { orderId } });
    await tx.fulfillment.updateMany({ where: { orderId }, data: { state: "FAILED" } });
    await audit(tx, actor, pending ? "order.refund_requested" : "order.cancelled", orderId);
  });
}
export async function rescheduleCollection(actor: Actor, orderId: string, slotId: string) {
  await serial(async tx => {
    const order = await orderContext(tx, orderId);
    requireThat(actor.id === order.buyerId || actor.role !== "CUSTOMER", "forbidden");
    const fulfillment = order.fulfillmentByorder;
    requireThat(fulfillment && (order.state === "PAID" || order.state === "OPEN" && order.expiresAt > new Date()));
    if (fulfillment.kind === "DELIVERY") requireThat(actor.role !== "CUSTOMER" && order.state === "PAID", "forbidden");
    if (fulfillment.slotId === slotId && fulfillment.state === "SCHEDULED") return;
    const cfg = await settings(tx);
    const slot = await slotAvailable(tx, slotId, fulfillment.kind, addTime(new Date(), days(cfg.advanceDays)));
    requireThat(!order.arrivalAt || slot.startsAt >= order.arrivalAt, "slot");
    await tx.fulfillment.update({ where: { id: fulfillment.id }, data: { slotId, state: "SCHEDULED" } });
    await audit(tx, actor, "fulfillment.rescheduled", orderId);
  });
}
export async function fulfill(actor: Actor, orderId: string, raw: unknown) {
  role(actor, "STAFF", "ADMIN");
  const data = z.object({ outcome: z.enum(["COMPLETED", "FAILED"]), reference: short }).parse(raw);
  await serial(async tx => {
    const order = await orderContext(tx, orderId);
    const fulfillment = order.fulfillmentByorder;
    requireThat(fulfillment?.reference === data.reference.toUpperCase());
    if (order.state === "FULFILLED" && data.outcome === "COMPLETED") return;
    requireThat(fulfillment.state === "SCHEDULED" && order.state === "PAID" && order.paymentByorder);
    const now = new Date();
    if (data.outcome === "COMPLETED") {
      for (const line of order.orderLineByorder) {
        const stock = line.inventory;
        requireThat(stock.custody === "STORED" && stock.health === "OK" && await tx.hold.count({ where: { inventoryId: stock.id, orderId } }));
        await tx.inventory.update({ where: { id: stock.id }, data: { custody: "OUT", owner: "BUYER", locationId: null } });
        await tx.movement.create({ data: { inventoryId: stock.id, fromId: stock.locationId, staffId: actor.id, kind: "FULFILLMENT" } });
        await tx.listing.update({ where: { id: line.listingId }, data: { state: "WITHDRAWN" } });
        if (line.consignmentId) {
          await tx.consignment.update({ where: { id: line.consignmentId }, data: { state: "SOLD" } });
          await tx.expiryTask.updateMany({ where: { consignmentId: line.consignmentId, resolvedAt: null }, data: { resolution: "SOLD", resolvedAt: now } });
          await tx.settlement.create({ data: {
            orderLineId: line.id, sellerId: stock.item.request.sellerId, amount: line.price - line.commission - line.fee,
            eligibleAt: now
          } });
        }
      }
      await tx.order.update({ where: { id: orderId }, data: { state: "FULFILLED" } });
      await tx.hold.deleteMany({ where: { orderId } });
    }
    await tx.fulfillment.update({ where: { id: fulfillment.id }, data: { state: data.outcome, completedAt: data.outcome === "COMPLETED" ? now : null } });
    await audit(tx, actor, "fulfillment." + data.outcome.toLowerCase(), orderId);
  });
}
export async function refund(actor: Actor, orderId: string, raw: unknown) {
  role(actor, "ADMIN");
  const data = z.object({ amount: z.coerce.number().int().min(1).max(500_000_000), reference: short, reason: short }).parse(raw);
  await serial(async tx => {
    const order = await orderContext(tx, orderId);
    if (order.refundByorder) {
      requireThat(order.refundByorder.amount === data.amount && order.refundByorder.reference === data.reference);
      return;
    }
    requireThat(order.state === "REFUND_PENDING" && order.paymentByorder?.amount === data.amount, "amount");
    await tx.refund.create({ data: { ...data, orderId, adminId: actor.id } });
    await tx.hold.deleteMany({ where: { orderId } });
    await tx.order.update({ where: { id: orderId }, data: { state: "REFUNDED" } });
    await audit(tx, actor, "refund.confirmed", orderId, { amount: data.amount });
  });
}
export async function settle(actor: Actor, settlementId: string, reference: string) {
  role(actor, "ADMIN");
  short.parse(reference);
  await serial(async tx => {
    const record = await tx.settlement.findUnique({ where: { id: settlementId }, include: { orderLine: { include: { order: true } } } });
    requireThat(record && record.eligibleAt <= new Date() && record.orderLine.order.state === "FULFILLED");
    if (record.paidAt) {
      requireThat(record.reference === reference);
      return;
    }
    const afterSale = await tx.afterSaleCase.findUnique({ where: { orderId: record.orderLine.orderId } });
    requireThat(!afterSale || afterSale.resolvedAt, "afterSaleOpen");
    await tx.settlement.update({ where: { id: settlementId }, data: { paidAt: new Date(), paidById: actor.id, reference } });
    await audit(tx, actor, "settlement.confirmed", settlementId, { amount: record.amount });
  });
}
export async function afterSales(actor: Actor, orderId: string, message: string, resolve: boolean) {
  const note = short.parse(message);
  await serial(async tx => {
    const order = await orderContext(tx, orderId);
    requireThat(order.state === "FULFILLED");
    const prior = await tx.afterSaleCase.findUnique({ where: { orderId } });
    if (resolve) {
      role(actor, "ADMIN");
      requireThat(prior && !prior.resolvedAt);
      await tx.afterSaleCase.update({ where: { orderId }, data: { resolvedAt: new Date(), resolution: note } });
    } else {
      role(actor, "CUSTOMER");
      requireThat(order.buyerId === actor.id, "forbidden");
      requireThat(!prior);
      await tx.afterSaleCase.create({ data: { orderId, reason: note } });
    }
    await audit(tx, actor, resolve ? "after_sales.resolved" : "after_sales.opened", orderId);
  });
}
export async function resolveExpiry(actor: Actor, taskId: string, raw: unknown) {
  role(actor, "ADMIN");
  const data = z.object({ action: z.enum(["RETURN", "DONATE", "BUYBACK"]), reference: optional(short), amount: optional(positive) }).parse(raw);
  await serial(async tx => {
    const task = await tx.expiryTask.findUnique({ where: { id: taskId }, include: {
      consignment: { include: { quote: true, item: { include: { inventoryByitem: true } } } }
    } });
    requireThat(task && !task.resolvedAt && task.automaticAmount === null);
    const c = task.consignment;
    const stock = c.item.inventoryByitem;
    requireThat(c.state === "EXPIRED" && stock?.custody === "STORED" && stock.owner === "SELLER");
    requireThat(c.quote.expiryMethod === data.action && !await tx.hold.count({ where: { inventoryId: stock.id } }));
    if (data.action === "BUYBACK") {
      requireThat(data.reference && data.amount && c.quote.guarantee === data.amount);
      await tx.acquisition.create({ data: { itemId: c.itemId, quoteId: c.quoteId, kind: "GUARANTEE", adminId: actor.id, amount: data.amount, reference: data.reference } });
      await tx.inventory.update({ where: { id: stock.id }, data: { owner: "EXITBOX" } });
      await tx.consignment.update({ where: { id: c.id }, data: { state: "BOUGHT_BACK" } });
    } else {
      await tx.inventory.update({ where: { id: stock.id }, data: { custody: "OUT", locationId: null } });
      await tx.movement.create({ data: { inventoryId: stock.id, staffId: actor.id, kind: data.action, fromId: stock.locationId } });
      await tx.consignment.update({ where: { id: c.id }, data: { state: data.action === "RETURN" ? "RETURNED" : "DONATED" } });
    }
    await tx.listing.updateMany({ where: { inventoryId: stock.id }, data: { state: "WITHDRAWN" } });
    await tx.expiryTask.update({ where: { id: taskId }, data: { resolution: data.action, resolvedAt: new Date() } });
    await audit(tx, actor, "expiry." + data.action.toLowerCase(), taskId);
  });
}
