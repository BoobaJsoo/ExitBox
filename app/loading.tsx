import { locale, translator } from "@/lib/locale";
export default async function Loading() {
  return <p className="wrap page" role="status">{translator(await locale())("正在加载…", "Loading…")}</p>;
}
