import { z } from "zod";

export class DomainError extends Error {}
export function requireThat(value: unknown, code = "transition"): asserts value {
  if (!value) throw new DomainError(code);
}
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
export const short = z.string().trim().min(1).max(160);
export const text = z.string().trim().max(3000);
export const amount = z.coerce.number().int().min(0).max(20_000_000);
export const positive = amount.min(1);
export function decimalToMinor(value: unknown) {
  requireThat(typeof value === "string" && /^\d{1,8}(\.\d{1,2})?$/.test(value.trim()), "moneyInput");
  const [whole, fraction = ""] = value.trim().split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export const date = z.string().regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/).transform((value, ctx) => {
  const parsed = new Date((value.length === 10 ? value + "T00:00" : value) + ":00+08:00");
  const day = new Date(value.slice(0, 10) + "T00:00:00Z");
  if (!Number.isFinite(+parsed) || !Number.isFinite(+day) || day.toISOString().slice(0, 10) !== value.slice(0, 10)
      || (value.length > 10 && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value.slice(11)))) {
    ctx.addIssue({ code: "custom", message: "date" });
    return z.NEVER;
  }
  return parsed;
});
export const days = (n: number) => n * 86400000;
export const hours = (n: number) => n * 3600000;
export const addTime = (value: Date, millis: number) => new Date(+value + millis);
export const commission = (price: number, basisPoints: number) => Math.floor((price * basisPoints + 5000) / 10000);
export const deadline = (state: string, expiresAt: Date, now = new Date()) => state === "ACTIVE" && expiresAt > now;
export const localDate = (date: Date, locale: string) => new Intl.DateTimeFormat(locale, {
  timeZone: "Asia/Shanghai", dateStyle: "medium", timeStyle: "short"
}).format(date);
export const money = (value: number, locale: string) => new Intl.NumberFormat(locale, {
  style: "currency", currency: "CNY", currencyDisplay: "narrowSymbol"
}).format(value / 100);
export const inventoryCode = (sequence: number) => "EB-" + String(sequence).padStart(6, "0");
export function withinBudget<T extends { price: number }>(items: T[], budget: number) {
  const selected: T[] = [];
  let total = 0;
  for (const item of items) {
    if (selected.length >= 8) break;
    if (item.price + total > budget) continue;
    selected.push(item);
    total += item.price;
  }
  return { selected, total, remaining: budget - total };
}
