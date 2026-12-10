export const collectionPoint = ["ExitBox 服务点（北京大学店）", "ExitBox service point (Peking University)"] as const;
export const consignmentPolicyVersion = "2026-12-10";
export const autoBuybackDays = 180;
export const autoBuybackPercent = 40;
export const autoBuybackFen = (quotedFen: number) => Math.max(1, Math.floor((quotedFen * autoBuybackPercent + 50) / 100));

export const checkoutHours = [9, 10, 11, 12, 13, 14, 15, 16] as const;
export function shanghaiDateTime(value: Date) {
  return new Date(+value + 8 * 3600000).toISOString();
}
export function isCheckoutHour(value: Date) {
  const local = shanghaiDateTime(value);
  return checkoutHours.some(hour => hour === Number(local.slice(11, 13))) && local.slice(14, 23) === "00:00.000";
}
export function checkoutTimeLabel(value: Date) {
  const local = shanghaiDateTime(value);
  return local.slice(11, 16) + "–" + String(Number(local.slice(11, 13)) + 1).padStart(2, "0") + ":00";
}
