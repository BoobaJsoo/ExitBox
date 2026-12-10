import Link from "next/link";
import { randomUUID } from "node:crypto";
import { userRequired } from "@/lib/auth";
import { db } from "@/lib/db";
import { available, publicInclude } from "@/lib/buying";
import { locale, translator } from "@/lib/locale";
import { settings } from "@/lib/selling";
import { addTime, days } from "@/lib/rules";
import { Empty } from "@/components/common";
import { Checkout } from "./checkout";
import { isCheckoutHour } from "@/lib/policies";

export default async function Cart() {
  const [actor, language, cfg] = await Promise.all([userRequired(), locale(), settings()]);
  const t = translator(language);
  const now = new Date();
  const [rows, availableRows, slots] = await Promise.all([
    db.cartItem.findMany({ where: { userId: actor.id }, include: { listing: { include: publicInclude } }, orderBy: { createdAt: "desc" } }),
    db.listing.findMany({ where: { ...available(now), cartItemBylisting: { some: { userId: actor.id } } }, select: { id: true } }),
    db.slot.findMany({ where: { purpose: { in: ["COLLECTION", "DELIVERY"] }, startsAt: { gt: now, lte: addTime(now, days(cfg.advanceDays)) } }, orderBy: { startsAt: "asc" } })
  ]);
  const ids = new Set(availableRows.map(row => row.id));
  return <section className="wrap narrow page"><div className="page-heading"><h1>{t("购物车", "Shopping cart")}</h1>
    <p>{t("提交订单后才预留实物库存。", "Inventory is reserved when you place an order.")}</p></div>
    {rows.length ? <Checkout language={language} submissionKey={randomUUID()}
      slots={slots.filter(slot => isCheckoutHour(slot.startsAt)).map(slot => ({ id: slot.id, purpose: slot.purpose, startsAt: slot.startsAt.toISOString() }))}
      rows={rows.map(({ listing }) => {
        const photo = listing.inventory.item.assetByitem[0];
        return { id: listing.id, title: t(listing.titleZh, listing.titleEn), price: listing.price,
          photo: photo ? "/media/" + photo.id : null, available: ids.has(listing.id), demo: listing.demo };
      })} /> :
      <Empty language={language}><Link href="/market">{t("浏览商品货架", "Browse the marketplace")}</Link></Empty>}
  </section>;
}
