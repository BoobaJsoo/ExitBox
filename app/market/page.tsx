import { db } from "@/lib/db";
import { available, publicInclude } from "@/lib/buying";
import { locale, translator, status } from "@/lib/locale";
import { Empty, Input, ItemCard, Select } from "@/components/common";
import type { Prisma } from "@prisma/client";

export default async function Market({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [query, language, categories] = await Promise.all([searchParams, locale(), db.category.findMany({ orderBy: { slug: "asc" } })]);
  const t = translator(language);
  const field = (name: string) => typeof query[name] === "string" ? query[name] as string : "";
  const q = field("q").trim().slice(0, 100);
  const category = field("category");
  const condition = field("condition");
  const price = (name: string) => /^\d{1,6}(\.\d{1,2})?$/.test(field(name)) ? Math.round(Number(field(name)) * 100) : undefined;
  const filters: Prisma.ListingWhereInput[] = [available()];
  if (q) filters.push({ OR: [{ titleZh: { contains: q, mode: "insensitive" } }, { titleEn: { contains: q, mode: "insensitive" } },
    { inventory: { item: { brand: { contains: q, mode: "insensitive" } } } }] });
  if (category) filters.push({ inventory: { item: { category: { slug: category } } } });
  if (condition) filters.push({ condition });
  const min = price("min"), max = price("max");
  if (min !== undefined || max !== undefined) filters.push({ price: { gte: min, lte: max } });
  const order = field("sort");
  const rows = await db.listing.findMany({ where: { AND: filters }, include: publicInclude,
    orderBy: order === "low" ? [{ price: "asc" }, { id: "asc" }] : order === "high" ? [{ price: "desc" }, { id: "asc" }] : [{ updatedAt: "desc" }, { id: "asc" }], take: 100 });
  return <section className="wrap page">
    <div className="page-heading"><p className="eyebrow">EXITBOX MARKET</p><h1>{t("商品货架", "Marketplace")}</h1><p>{t("已入库好物，支持预约自提。", "Shop items in stock and reserve a collection time.")}</p></div>
    <form className="market-filters">
      <Input name="q" label={t("关键词", "Search")} type="search" value={q} />
      <Select name="category" label={t("分类", "Category")} options={categories.map(c => [c.slug, t(c.zh, c.en)])} value={category} optional />
      <Select name="condition" label={t("成色", "Condition")} options={["NEW", "LIKE_NEW", "GOOD", "FAIR"].map(c => [c, status(c, language)])} value={condition} optional />
      <label>{t("最低价（元）", "Min price (¥)")}<input name="min" type="number" min="0" step=".01" defaultValue={field("min")} /></label>
      <label>{t("最高价（元）", "Max price (¥)")}<input name="max" type="number" min="0" step=".01" defaultValue={field("max")} /></label>
      <Select name="sort" label={t("排序", "Sort")} value={order || "new"} options={[
        ["new", t("最新更新", "Recently updated")], ["low", t("价格从低到高", "Price low to high")], ["high", t("价格从高到低", "Price high to low")]
      ]} />
      <button className="button" type="submit">{t("搜索", "Apply")}</button>
    </form>
    <p className="meta">{t("显示商品", "Showing items")} · {rows.length}</p>
    {rows.length ? <div className="product-grid">{rows.map((listing, index) => <ItemCard key={listing.id} listing={listing} language={language} eager={index < 4} />)}</div> :
      <Empty language={language}>{t("没有符合筛选条件的在库商品。", "No available items match your filters.")}</Empty>}
  </section>;
}
