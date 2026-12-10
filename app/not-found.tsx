import Link from "next/link";
import { locale, translator } from "@/lib/locale";
export default async function NotFound() {
  const t = translator(await locale());
  return <div className="wrap page"><h1>{t("找不到此页面", "Page unavailable")}</h1><Link href="/">{t("返回首页", "Return home")}</Link></div>;
}
