import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { available, publicInclude } from "@/lib/buying";
import { currentUser } from "@/lib/auth";
import { locale, translator, status } from "@/lib/locale";
import { money } from "@/lib/rules";
import { hidden } from "@/components/common";
import { ActionForm } from "@/app/ui";

export default async function Product({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, language, actor] = await Promise.all([params, locale(), currentUser()]);
  const [item, inStock] = await Promise.all([
    db.listing.findFirst({ where: { id, state: "PUBLISHED" }, include: publicInclude }),
    db.listing.count({ where: { id, ...available() } })
  ]);
  if (!item) notFound();
  const t = translator(language);
  const product = item.inventory.item;
  const demoIllustration = item.demo && /^demo-\d{2}$/.test(product.request.submissionKey);
  const favorite = actor?.role === "CUSTOMER" && await db.favorite.count({ where: { userId: actor.id, listingId: id } });
  const title = t(item.titleZh, item.titleEn);
  return <section className="wrap page">
    <Link className="text-link" href="/market">← {t("商品货架", "Marketplace")}</Link>
    <div className="product-detail">
      <div className="gallery">{product.assetByitem.map(asset => <img key={asset.id} src={"/media/" + asset.id} alt={title} />)}</div>
      <div><p className="eyebrow">{t(product.category.zh, product.category.en)}</p><h1>{title}</h1>
      <p className="price">{money(item.price, language)}</p>
      {product.quantity !== null && <p>{t("整批出售，包含", "Sold as one lot with")} {product.quantity} {t("件", "items")}</p>}
      {item.demo && <p className="demo">{demoIllustration ? t("课堂演示商品，图片为 AI 生成示意图", "Classroom demo with AI-generated product illustration") : t("课堂演示商品", "Classroom demo")}</p>}
      <p>{t(item.descriptionZh, item.descriptionEn)}</p>
      <dl><div><dt>{t("成色", "Condition")}</dt><dd>{status(item.condition, language)}</dd></div>
        <div><dt>{t("已知瑕疵", "Known defects")}</dt><dd>{item.defects || "—"}</dd></div>
        {(product.brand || product.model) && <div><dt>{t("品牌 / 型号", "Brand / model")}</dt><dd>{[product.brand, product.model].filter(Boolean).join(" / ")}</dd></div>}
        <div><dt>{t("库存", "Availability")}</dt><dd>{inStock ? t("可下单 · 已通过入库质检", "Available · passed warehouse inspection") : t("暂不可下单", "Unavailable")}</dd></div></dl>
      {inStock > 0 && (actor?.role === "CUSTOMER" ? <div className="actions">
        <ActionForm command="cart" language={language} label={t("加入购物车", "Add to cart")} inline>{hidden("target", id)}{hidden("include", "true")}</ActionForm>
        <ActionForm command="favorite" language={language} label={favorite ? t("取消收藏", "Remove favorite") : t("收藏", "Favorite")} inline>{hidden("target", id)}{hidden("include", favorite ? "false" : "true")}</ActionForm>
        <Link href="/cart">{t("查看购物车", "View cart")} ↗</Link>
      </div> : !actor && <Link className="button" href="/login">{t("登录后选购", "Sign in to shop")}</Link>)}
      </div>
    </div>
  </section>;
}
