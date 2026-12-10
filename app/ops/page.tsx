import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { userRequired } from "@/lib/auth";
import { locale, translator, status, type Locale } from "@/lib/locale";
import { localDate, money } from "@/lib/rules";
import { Empty, hidden, Input, Panel, Select, Tag } from "@/components/common";
import { ActionForm } from "../ui";
import { Inventory, Intake, PickupQueue } from "./warehouse";
import { AdminView } from "./admin";

export default async function Operations({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; custody?: string }> }) {
  const [actor, language, query] = await Promise.all([userRequired(), locale(), searchParams]);
  if (actor.role === "CUSTOMER") notFound();
  const t = translator(language);
  const view = query.view ?? "overview";
  const common = [
    ["overview", t("运营概览", "Overview")], ["intake", t("申请、报价与质检", "Applications, quotes and inspection")],
    ["clearance", t("清仓审核", "Clearance review")],
    ["pickups", t("取件预约", "Pickup bookings")], ["inventory", t("仓储管理", "Warehouse")],
    ["listings", t("商品货架", "Manage listings")],
    ["orders", t("订单与交付", "Orders and fulfillment")]
  ];
  const admin = [
    ["finance", t("付款、退款和结算", "Payments, refunds and settlements")], ["expiry", t("寄卖到期", "Consignment expiry")],
    ["reference", t("市场参考价", "Market references")], ["ai", t("AI 运行记录", "AI usage")],
    ["configuration", t("员工与系统设置", "Employees and settings")], ["audit", t("审计日志", "Audit history")]
  ];
  const nav = [...common, ...(actor.role === "ADMIN" ? admin : [])];
  const label = nav.find(([key]) => key === view)?.[1];
  if (!label) notFound();
  return <div className="wrap ops page">
    <aside><p className="eyebrow">{t("运营后台", "OPERATIONS")}</p><nav aria-label={t("后台导航", "Operations navigation")}>
      {nav.map(([key, name]) => <Link aria-current={key === view ? "page" : undefined} key={key} href={"/ops?view=" + key}>{name}</Link>)}
    </nav></aside>
    <section className="ops-main"><div className="page-heading"><h1>{label}</h1>{actor.demo && <p className="demo">{t("演示帐户", "Demo account")}</p>}</div>
    {view === "overview" && <Overview language={language} />}
    {view === "intake" && <Intake language={language} admin={actor.role === "ADMIN"} />}
    {view === "clearance" && <Intake language={language} admin={actor.role === "ADMIN"} clearance />}
    {view === "pickups" && <PickupQueue language={language} />}
    {view === "inventory" && <Inventory language={language} query={query.q} custody={query.custody} />}
    {view === "listings" && <Inventory language={language} query={query.q} custody={query.custody} listingMode />}
    {view === "orders" && <OrderQueue language={language} />}
    {admin.some(([key]) => key === view) && actor.role === "ADMIN" && <AdminView view={view} language={language} />}
    </section>
  </div>;
}
async function Overview({ language }: { language: Locale }) {
  const t = translator(language);
  const counts = await Promise.all([
    db.item.count({ where: { review: { in: ["SUBMITTED", "NEEDS_INFO"] } } }),
    db.inventory.count({ where: { custody: "TEMPORARY" } }),
    db.inventory.count({ where: { custody: "STORED" } }),
    db.order.count({ where: { state: "PAID" } })
  ]);
  return <div className="metric-grid">{[
    [t("待审核商品", "Items awaiting review"), "/ops?view=intake"],
    [t("暂存商品", "Items in temporary custody"), "/ops?view=inventory"],
    [t("在库实物", "Physical stock"), "/ops?view=inventory"],
    [t("待交付订单", "Paid orders awaiting handover"), "/ops?view=orders"]
  ].map(([label, url], i) => <Link className="metric" href={url} key={label}><span>{label}</span><strong>{counts[i]}</strong></Link>)}</div>;
}
async function OrderQueue({ language }: { language: Locale }) {
  const t = translator(language);
  const orders = await db.order.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { fulfillmentByorder: true } });
  return <Panel title={t("最近订单", "Recent orders")}>{orders.length ? <div className="table-wrap"><table><thead><tr>
    <th>{t("订单", "Order")}</th><th>{t("状态", "Status")}</th><th>{t("交付", "Handover")}</th><th>{t("金额", "Amount")}</th><th>{t("操作", "Actions")}</th>
  </tr></thead><tbody>{orders.map(row => <tr key={row.id}>
    <td>{row.id}<p className="meta">{localDate(row.createdAt, language)} {row.demo && t("· 演示", "· Demo")}</p></td>
    <td><Tag value={row.state === "OPEN" && row.expiresAt <= new Date() ? "EXPIRED" : row.state} language={language} /></td>
    <td>{row.fulfillmentByorder && status(row.fulfillmentByorder.kind, language)}</td>
    <td>{money(row.subtotal + row.deliveryFee, language)}</td>
    <td><Link className="button small secondary" href={"/orders/" + row.id}>{t("查看订单", "View order")}</Link></td>
  </tr>)}</tbody></table></div> : <Empty language={language} />}</Panel>;
}
