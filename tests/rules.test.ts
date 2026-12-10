import { describe, expect, it } from "vitest";
import { commission, date, deadline, decimalToMinor, inventoryCode, withinBudget } from "../lib/rules";
import { providerIssue } from "../lib/ai";
import { itemSchema, settingsSchema, defaults } from "../lib/selling";

describe("transaction rules", () => {
  it("converts yuan without floating-point rounding and distinguishes provider failures", () => {
    expect(decimalToMinor("19.9")).toBe(1990);
    expect(decimalToMinor("19.90")).toBe(1990);
    expect(() => decimalToMinor("19.999")).toThrow("moneyInput");
    expect(providerIssue(429, "1305")).toBe("aiBusy");
    expect(providerIssue(429, "1302")).toBe("aiProviderRate");
    expect(providerIssue(429, "1113")).toBe("aiQuota");
    expect(providerIssue(400, "1211")).toBe("aiModel");
    expect(providerIssue(500, "1234")).toBe("aiNetwork");
  });
  it("rounds commission half up in CNY fen", () => {
    expect(commission(1005, 2000)).toBe(201);
    expect(commission(5, 1000)).toBe(1);
    expect(commission(4, 1000)).toBe(0);
    expect(commission(100, 10000)).toBe(100);
  });
  it("validates dates in China Standard Time", () => {
    expect(date.parse("2027-01-01T09:30").toISOString()).toBe("2027-01-01T01:30:00.000Z");
    expect(date.safeParse("2027-02-29").success).toBe(false);
    expect(date.safeParse("2027-01-01T24:00").success).toBe(false);
  });
  it("expires authorization precisely at the deadline", () => {
    const end = new Date("2027-02-01Z");
    expect(deadline("ACTIVE", end, new Date(+end - 1))).toBe(true);
    expect(deadline("ACTIVE", end, end)).toBe(false);
    expect(deadline("EXPIRED", end, new Date(+end - 1))).toBe(false);
  });
  it("chooses only supplied items and totals within the budget", () => {
    expect(withinBudget([{ id: "x", price: 500 }, { id: "a", price: 100 }, { id: "b", price: 225 }], 350))
      .toEqual({ selected: [{ id: "a", price: 100 }, { id: "b", price: 225 }], total: 325, remaining: 25 });
  });
  it("rejects invalid settings and application selections", () => {
    expect(settingsSchema.parse(defaults).guaranteeEnabled).toBe(false);
    expect(settingsSchema.safeParse({ ...defaults, commissionBps: 10001 }).success).toBe(false);
    const entry = { categoryId: "tech", typeName: " 显示器 ", service: "CONSIGN", titleZh: "27 寸显示器", condition: "GOOD" };
    expect(itemSchema.parse(entry).typeName).toBe("显示器");
    expect(itemSchema.safeParse({ ...entry, typeName: " " }).success).toBe(false);
    expect(itemSchema.safeParse({ ...entry, titleZh: "" }).success).toBe(false);
    expect(inventoryCode(12)).toBe("EB-000012");
  });
});
