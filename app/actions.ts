"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { account, logout, role, throttle, userRequired } from "@/lib/auth";
import { db, serial } from "@/lib/db";
import { bilingual, extractReceipt, plan, snapAndSell } from "@/lib/ai";
import * as sell from "@/lib/selling";
import * as buy from "@/lib/buying";
import { date, decimalToMinor, DomainError, id, positive, requireThat, short, text } from "@/lib/rules";
import { images, validatedImage } from "@/lib/storage";
import { locale } from "@/lib/locale";
import { collectionPoint, consignmentPolicyVersion, isCheckoutHour } from "@/lib/policies";

export type Result = { code?: string; url?: string; suggestion?: Record<string, unknown>; recordId?: string };
function fields(data: FormData) {
  return Object.fromEntries([...data.entries()].filter(([, value]) => typeof value === "string"));
}
function fileList(data: FormData, name: string) {
  return data.getAll(name).filter((value): value is File => value instanceof File && value.size > 0);
}
const target = (raw: Record<string, unknown>) => id.parse(raw.target);
const decimalFields: Record<string, string[]> = {
  quote: ["price", "minimum", "fee", "guarantee", "commissionBps"],
  renew: ["price", "minimum"], acquisition: ["amount"], listing: ["price"],
  payment: ["amount"], refund: ["amount"], deliveryQuote: ["quotedFee"], expiry: ["amount"],
  plan: ["budget"], expense: ["amount"], settings: ["commissionBps"], clearance: ["expectedPrice"]
};
export async function setLocale(value: string) {
  requireThat(value === "en" || value === "zh-CN");
  (await cookies()).set("exitbox_locale", value, { path: "/", maxAge: 31536000, sameSite: "lax" });
}
export async function signOut() {
  await logout();
  redirect("/");
}
export async function perform(command: string, form: FormData): Promise<Result> {
  const raw = fields(form);
  const pending: string[] = [];
  async function store(file: File) {
    const { bytes, mime, key } = await validatedImage(file);
    await images.save(key, bytes);
    pending.push(key);
    return { id: key, mime };
  }
  try {
    for (const key of decimalFields[command] ?? []) {
      if (raw[key] !== undefined && raw[key] !== "") raw[key] = String(decimalToMinor(raw[key]));
    }
    if (command === "login" || command === "register") {
      return { url: await account(raw, command === "register") };
    }
    const actor = await userRequired();
    await throttle("mutation", actor.id, 180, 5);
    let url: string | undefined;
    switch (command) {
      case "sell": {
        role(actor, "CUSTOMER");
        requireThat(raw.termsVersion === consignmentPolicyVersion, "consignmentTerms");
        const count = z.coerce.number().int().min(1).max(5).parse(raw.count);
        const items = await Promise.all(Array.from({ length: count }, (_, i) => i).map(async index => {
          const prefix = index + ".";
          const data = Object.fromEntries(Object.entries(raw).filter(([key]) => key.startsWith(prefix)).map(([key, value]) => [key.slice(prefix.length), value])) as z.input<typeof sell.itemSchema>;
          data.service = "CONSIGN";
          for (const key of ["originalPrice", "expectedPrice"] as const) {
            if (data[key] !== undefined && data[key] !== "") data[key] = decimalToMinor(data[key]);
          }
          sell.itemSchema.parse(data);
          const files = fileList(form, prefix + "photos");
          requireThat(files.length > 0 && files.length <= 4, "image");
          const receipt = fileList(form, prefix + "receipt")[0];
          return { data, files, receipt };
        }));
        const stored = [];
        for (const item of items) {
          const photos = [];
          for (const photo of item.files) photos.push(await store(photo));
          stored.push({ data: item.data, photos, receipt: item.receipt ? await store(item.receipt) : undefined });
        }
        const result = await sell.submitSale(actor, id.parse(raw.submissionKey), stored, consignmentPolicyVersion);
        if (!result.created) await Promise.all(pending.map(key => images.remove(key)));
        pending.length = 0;
        url = "/selling";
        break;
      }
      case "clearance": {
        role(actor, "CUSTOMER");
        const file = fileList(form, "photo")[0];
        requireThat(file, "image");
        sell.clearanceSchema.parse(raw);
        const result = await sell.submitClearance(actor, id.parse(raw.submissionKey), raw, await store(file));
        if (!result.created) await Promise.all(pending.map(key => images.remove(key)));
        pending.length = 0;
        break;
      }
      case "withdrawClearance": await sell.withdrawClearance(actor, target(raw)); break;
      case "automaticBuybackPaid": await buy.payAutomaticBuyback(actor, target(raw), short.parse(raw.reference)); break;
      case "quote": await sell.quoteItem(actor, target(raw), raw); break;
      case "decision": await sell.decideQuote(actor, target(raw), id.parse(raw.quoteId), z.enum(["ACCEPTED", "REJECTED"]).parse(raw.decision)); break;
      case "review": await sell.reviewItem(actor, target(raw), raw); break;
      case "reply": await sell.replyToReview(actor, target(raw), short.parse(raw.note)); break;
      case "book": await sell.bookPickup(actor, { ...raw, itemIds: form.getAll("itemIds") }); break;
      case "pickup": await sell.pickupAction(actor, target(raw), short.parse(raw.outcome), z.array(id).max(25).parse(form.getAll("itemIds")), sell.optional(id).parse(raw.staffId)); break;
      case "inspect": {
        role(actor, "STAFF", "ADMIN");
        const photos = fileList(form, "photos");
        requireThat(photos.length <= 4, "image");
        const stored = [];
        for (const photo of photos) stored.push(await store(photo));
        await sell.inspect(actor, target(raw), raw, stored);
        pending.length = 0;
        break;
      }
      case "acquisition": await sell.acquisition(actor, target(raw), raw); break;
      case "admit": await sell.admit(actor, target(raw), id.parse(raw.locationId)); break;
      case "listing": await sell.updateListing(actor, target(raw), raw); break;
      case "move": await sell.moveInventory(actor, target(raw), raw); break;
      case "cart": case "favorite": await buy.membership(actor, target(raw), command, raw.include === "true"); break;
      case "checkout": {
        const bookingDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).parse(raw.bookingDate);
        url = "/orders/" + (await buy.checkout(actor, { ...raw, bookingDate, listingIds: form.getAll("listingIds") })).id;
        break;
      }
      case "cancel": await buy.cancelOrder(actor, target(raw)); break;
      case "reschedule": await buy.rescheduleCollection(actor, target(raw), id.parse(raw.slotId)); break;
      case "evidence": {
        role(actor, "CUSTOMER");
        const file = fileList(form, "evidence")[0];
        requireThat(file, "image");
        await buy.paymentEvidence(actor, target(raw), await store(file));
        pending.length = 0;
        break;
      }
      case "payment": await buy.verifyPayment(actor, target(raw), raw); break;
      case "deliveryQuote": case "deliveryAccept": await buy.delivery(actor, target(raw), raw, command === "deliveryAccept"); break;
      case "fulfill": await buy.fulfill(actor, target(raw), raw); break;
      case "refund": await buy.refund(actor, target(raw), raw); break;
      case "settle": await buy.settle(actor, target(raw), short.parse(raw.reference)); break;
      case "afterSale": case "resolveAfterSale": await buy.afterSales(actor, target(raw), short.parse(raw.note), command === "resolveAfterSale"); break;
      case "sweep": await buy.sweep(actor); break;
      case "expiry": await buy.resolveExpiry(actor, target(raw), raw); break;
      case "renew": case "activateRenewal": await sell.renewal(actor, target(raw), raw, command === "activateRenewal"); break;
      case "plan": {
        role(actor, "CUSTOMER");
        url = "/planner?plan=" + (await plan(actor, raw)).id;
        break;
      }
      case "bundle": {
        role(actor, "CUSTOMER");
        const ids = z.array(id).min(1).max(8).parse(form.getAll("listingIds"));
        await serial(async tx => {
          const rows = await tx.listing.findMany({ where: { ...buy.available(), id: { in: ids }, demo: actor.demo }, select: { id: true } });
          requireThat(rows.length === new Set(ids).size, "conflict");
          await tx.cartItem.createMany({ data: rows.map(row => ({ userId: actor.id, listingId: row.id })), skipDuplicates: true });
        });
        url = "/cart";
        break;
      }
      case "snap": case "receipt": case "bilingual": {
        if (command === "bilingual") {
          role(actor, "STAFF", "ADMIN");
          const listingItem = await db.item.findUnique({ where: { id: target(raw) }, include: {
            inspectionByitem: { take: 1, orderBy: { createdAt: "desc" } }
          } });
          requireThat(listingItem, "missing");
          const inspection = listingItem.inspectionByitem[0];
          const output = await bilingual(actor, [listingItem.titleZh, listingItem.descriptionZh, listingItem.defects,
            inspection?.defects, inspection?.functionTests, inspection?.condition].filter(Boolean).join("\n").slice(0, 3000));
          return { suggestion: output.result, recordId: output.recordId };
        }
        role(actor, "CUSTOMER");
        requireThat(raw.consent === "on", "consent");
        const input = fileList(form, "image")[0];
        requireThat(input, "image");
        const { bytes } = await validatedImage(input);
        const photo = await sharp(bytes).resize(1280, 1280, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
        const output = command === "snap" ? await snapAndSell(actor, photo, await locale()) : await extractReceipt(actor, photo);
        return { suggestion: output.result, recordId: output.recordId };
      }
      case "correction": {
        const recordId = target(raw);
        requireThat(await db.aiRecord.count({ where: { id: recordId, userId: actor.id } }), "forbidden");
        const revised = text.parse(raw.note);
        await db.aiCorrection.create({ data: { userId: actor.id, recordId, fields: { note: revised } } });
        break;
      }
      case "profile": await db.user.update({ where: { id: actor.id }, data: { name: short.parse(raw.name) } }); break;
      case "demand": {
        role(actor, "CUSTOMER");
        await db.demand.create({ data: { userId: actor.id, description: short.parse(raw.description) } });
        break;
      }
      case "slot": case "location": case "settings": case "employee": case "expense": case "aiSettings": {
        await adminCommand(actor, command, raw);
        break;
      }
      default: requireThat(false, "invalid");
    }
    revalidatePath("/", "layout");
    return { code: "ok", url };
  } catch (error) {
    await Promise.all(pending.map(key => images.remove(key)));
    if (error instanceof DomainError) return { code: error.message };
    if (error instanceof z.ZodError) return { code: "invalid" };
    if (error instanceof Prisma.PrismaClientKnownRequestError) return { code: error.code === "P2002" ? "conflict" : "server" };
    if (error instanceof Error && "digest" in error && String(error.digest).startsWith("NEXT_REDIRECT")) throw error;
    return { code: "server" };
  }
}
async function adminCommand(actor: Awaited<ReturnType<typeof userRequired>>, command: string, raw: Record<string, unknown>) {
  role(actor, "ADMIN");
  await serial(async tx => {
    let entity = actor.id;
    switch (command) {
      case "slot": {
        const data = z.object({ point: short, purpose: z.enum(["PICKUP_HOME", "PICKUP_DROP", "COLLECTION", "DELIVERY"]),
          startsAt: date, capacity: z.coerce.number().int().min(1).max(1000) }).parse(raw);
        requireThat(data.startsAt > new Date(), "slot");
        if (["COLLECTION", "DELIVERY"].includes(data.purpose)) requireThat(isCheckoutHour(data.startsAt), "slot");
        if (data.purpose === "COLLECTION") {
          requireThat(!await tx.slot.count({ where: { purpose: data.purpose, startsAt: data.startsAt } }), "slot");
          data.point = collectionPoint[0];
        }
        entity = (await tx.slot.create({ data })).id;
        break;
      }
      case "location": {
        const data = z.object({ warehouseId: id, label: short, capacity: z.coerce.number().int().min(1).max(10000) }).parse(raw);
        entity = (await tx.location.create({ data })).id;
        break;
      }
      case "settings": {
        const value = sell.settingsSchema.parse({ ...raw, guaranteeEnabled: raw.guaranteeEnabled === "on" });
        await tx.setting.upsert({ where: { key: "operations" }, create: { key: "operations", value }, update: { value } });
        break;
      }
      case "aiSettings": {
        const value = Object.fromEntries(["snap", "receipt", "listing", "dorm"].map(feature => [feature, raw[feature] === "on"]));
        await tx.setting.upsert({ where: { key: "ai_features" }, create: { key: "ai_features", value }, update: { value } });
        break;
      }
      case "employee": {
        const data = z.object({ email: z.string().trim().toLowerCase().email(), name: short,
          role: z.enum(["STAFF", "ADMIN"]), password: z.string().min(10).refine(s => Buffer.byteLength(s) <= 72) }).parse(raw);
        const existing = await tx.user.findUnique({ where: { email: data.email } });
        requireThat(!existing || (existing.id !== actor.id && existing.role !== "CUSTOMER" && existing.demo === actor.demo), "forbidden");
        const passwordHash = await bcrypt.hash(data.password, 12);
        const user = await tx.user.upsert({ where: { email: data.email },
          create: { email: data.email, name: data.name, role: data.role, passwordHash, demo: actor.demo },
          update: { name: data.name, role: data.role, passwordHash, disabled: raw.disabled === "on" } });
        await tx.session.deleteMany({ where: { userId: user.id } });
        entity = user.id;
        break;
      }
      case "expense": {
        const data = z.object({ amount: positive, description: short }).parse(raw);
        entity = (await tx.expense.create({ data: { ...data, adminId: actor.id } })).id;
        break;
      }
    }
    await sell.audit(tx, actor, "admin." + command, entity);
  });
}
