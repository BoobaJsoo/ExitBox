import Link from "next/link";
import { userRequired } from "@/lib/auth";
import { db } from "@/lib/db";
import { locale, translator } from "@/lib/locale";
import { localDate, money } from "@/lib/rules";
import { Empty, Tag } from "@/components/common";

export default async function Orders() {
  const [actor, language] = await Promise.all([userRequired(), locale()]);
  const t = translator(language);
  const orders = await db.order.findMany({ where: { buyerId: actor.id }, orderBy: { createdAt: "desc" }, include: { orderLineByorder: true, fulfillmentByorder: true } });
  return <section className="wrap narrow page"><h1>{t("我的订单", "My orders")}</h1>
    {!orders.length ? <Empty language={language} /> : orders.map(order => <article className="panel row" key={order.id}>
      <div><Link href={"/orders/" + order.id}>{order.id}</Link><p className="meta">{localDate(order.createdAt, language)} · {order.orderLineByorder.length} {t("件商品", "items")}</p></div>
      <div><strong>{money(order.subtotal + order.deliveryFee, language)}</strong><p><Tag value={order.state === "OPEN" && order.expiresAt <= new Date() ? "EXPIRED" : order.state} language={language} /></p></div>
    </article>)}
  </section>;
}
