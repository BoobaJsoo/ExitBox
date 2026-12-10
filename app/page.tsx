import Link from "next/link";
import { db } from "@/lib/db";
import { available, publicInclude } from "@/lib/buying";
import { locale, translator } from "@/lib/locale";
import { Empty, ItemCard } from "@/components/common";

const icons: Record<string, string> = { study: "✎", dorm: "⌂", appliances: "◉", tech: "⌘", winter: "❄", sport: "◎", travel: "↗", books: "▤" };
export default async function Home() {
  const language = await locale();
  const t = translator(language);
  const [categories, listings] = await Promise.all([
    db.category.findMany({ orderBy: { slug: "asc" } }),
    db.listing.findMany({ where: available(), include: publicInclude, orderBy: { updatedAt: "desc" }, take: 4 })
  ]);
  return <>
    <section className="wrap hero"><div className="hero-copy">
      <p className="eyebrow">{t("校园二手循环商店", "CAMPUS RECOMMERCE")}</p>
      <h1>{t("轻装离校，", "Leave Light.")}<br />{t("轻松入住。", "Live Circular.")}</h1>
      <p className="intro">{t("让一个人的离开，成为另一个人的开始。", "Give the things you leave behind a place in someone’s new beginning.")}</p>
      <div className="actions"><Link className="button" href="/sell">{t("我要出售", "Sell my items")} <span aria-hidden="true">↗</span></Link>
      <Link className="button secondary" href="/market">{t("我要购买", "Shop the marketplace")}</Link></div>
    </div><div className="hero-media"><div className="hero-caption">{t("为下一段校园生活，续用好物。", "Good things for your next chapter.")}</div></div></section>
    <section className="wrap section">
      <div className="section-title"><div><p className="eyebrow">{t("按品类选购", "SHOP BY CATEGORY")}</p><h2>{t("从生活所需开始", "Find your campus essentials")}</h2></div>
        <Link className="text-link" href="/market">{t("浏览全部", "Browse all")} ↗</Link></div>
      <div className="categories">{categories.map(category => <Link key={category.id} href={"/market?category=" + category.slug}>
        <span aria-hidden="true">{icons[category.slug] ?? "◇"}</span>{t(category.zh, category.en)}</Link>)}</div>
    </section>
    <section className="wrap section">
      <div className="section-title"><h2>{t("现在可选购", "Available on the shelf")}</h2><Link className="text-link" href="/market">{t("前往商品货架", "Explore the marketplace")} ↗</Link></div>
      {listings.length ? <div className="product-grid">{listings.map(listing => <ItemCard key={listing.id} listing={listing} language={language} />)}</div> : <Empty language={language} />}
    </section>
    <section className="service-band"><div className="wrap section">
      <h2>{t("为离校和入住留一点余地", "Make room for the move")}</h2>
      <div className="service-grid">
        <article><h3>{t("委托寄卖", "Smart Sell")}</h3><p>{t("交给 ExitBox 质检、保管和销售。成交并交付后按协议结算。", "ExitBox inspects, stores and lists your item. Receive your agreed share after sale and handover.")}</p><Link href="/sell">{t("了解寄卖", "Start a consignment")} ↗</Link></article>
        <article><h3>{t("快速清仓", "Quick Exit")}</h3><p>{t("批量登记生活用品，确认报价后预约上门清点。", "List household goods in lots, accept offers and book a pickup.")}</p><Link href="/clearance">{t("申请清仓", "Request clearance")} ↗</Link></article>
        <article><h3>{t("AI 拍照出售", "AI Snap & Sell")}</h3><p>{t("从一张商品照片生成登记建议，核对后提交。", "Start with a photo, then review the suggested item details before submitting.")}</p><Link href="/sell?service=consignment#ai">{t("试试拍照登记", "Open Snap & Sell")} ↗</Link></article>
        <article><h3>{t("AI 入住规划师", "AI Dorm Planner")}</h3><p>{t("告诉我们需求和预算，从实际在库商品中制定入住清单。", "Build a move-in list from available inventory based on your needs and budget.")}</p><Link href="/planner">{t("制定清单", "Make a plan")} ↗</Link></article>
      </div>
    </div></section>
    <section className="wrap section how-strip"><h2>{t("一件好物的下一站", "The next stop for good things")}</h2>
      <ol><li>{t("申请出售", "Submit an item")}</li><li>{t("质检入库", "Inspect and store")}</li><li>{t("选购交付", "Shop and collect")}</li></ol>
      <Link className="text-link" href="/guide">{t("工作流程与常见问题", "How ExitBox works and FAQ")} ↗</Link>
    </section>
  </>;
}
