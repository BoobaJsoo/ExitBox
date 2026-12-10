import { userRequired } from "@/lib/auth";
import { db } from "@/lib/db";
import { locale, translator } from "@/lib/locale";
import { publicInclude } from "@/lib/buying";
import { Empty, hidden, ItemCard } from "@/components/common";
import { ActionForm } from "../ui";

export default async function Favorites() {
  const [actor, language] = await Promise.all([userRequired(), locale()]);
  const t = translator(language);
  const saved = await db.favorite.findMany({ where: { userId: actor.id }, include: { listing: { include: publicInclude } } });
  return <section className="wrap page"><h1>{t("我的收藏", "Favorites")}</h1>
    {saved.length ? <div className="product-grid">{saved.map(row => <div key={row.id}>
      {row.listing.state === "PUBLISHED" ? <ItemCard listing={row.listing} language={language} /> : <p>{t(row.listing.titleZh, row.listing.titleEn)} · {t("已下架", "Withdrawn")}</p>}
      <ActionForm command="favorite" language={language} label={t("移除收藏", "Remove favorite")} inline>{hidden("target", row.listingId)}{hidden("include", "false")}</ActionForm>
    </div>)}</div> : <Empty language={language} />}
  </section>;
}
