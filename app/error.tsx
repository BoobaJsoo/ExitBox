"use client";
import { translator } from "@/lib/locale-client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = translator(typeof document !== "undefined" && document.documentElement.lang === "en" ? "en" : "zh-CN");
  return <div className="wrap page"><h1>{t("页面暂不可用", "Page temporarily unavailable")}</h1><button className="button" onClick={reset}>{t("重试", "Retry")}</button></div>;
}
