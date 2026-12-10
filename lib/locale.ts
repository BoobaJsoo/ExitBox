import { cookies } from "next/headers";
import type { Locale } from "./locale-client";
export * from "./locale-client";
export async function locale(): Promise<Locale> {
  return (await cookies()).get("exitbox_locale")?.value === "en" ? "en" : "zh-CN";
}
