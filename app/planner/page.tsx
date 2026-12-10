import Link from "next/link";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/auth";
import { available, publicInclude } from "@/lib/buying";
import { locale, translator } from "@/lib/locale";
import { localDate, money, withinBudget } from "@/lib/rules";
import { DecimalInput, Area, Empty, hidden, Input, ItemCard, Panel } from "@/components/common";
import { ActionForm } from "../ui";
import { z } from "zod";

export default async function Planner({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  const [actor, language, query] = await Promise.all([currentUser(), locale(), searchParams]);
  const t = translator(language);
  const saved = actor?.role === "CUSTOMER" ? await db.dormPlan.findMany({ where: { userId: actor.id }, orderBy: { createdAt: "desc" }, take: 30 }) : [];
  const selected = saved.find(row => row.id === query.plan);
  const parsed = z.object({ ids: z.array(z.string()), assisted: z.boolean(), missing: z.array(z.string()), missingCategories: z.array(z.string()) }).safeParse(selected?.result);
  const input = z.object({ budget: z.number(), needs: z.string() }).safeParse(selected?.input);
  const ids = parsed.success ? parsed.data.ids : [];
  const [rows, categories] = await Promise.all([
    ids.length ? db.listing.findMany({ where: { ...available(), id: { in: ids } }, include: publicInclude, orderBy: { price: "asc" } }) : [],
    parsed.success && parsed.data.missingCategories.length ? db.category.findMany({ where: { slug: { in: parsed.data.missingCategories } } }) : []
  ]);
  const fit = withinBudget(rows, input.success ? input.data.budget : 0);
  return <section className="wrap page"><div className="page-heading"><p className="eyebrow">EXITBOX DORM PLANNER</p>
    <h1>{t("AI 入住规划师", "AI Dorm Planner")}</h1><p>{t("用现有在库好物制定入住清单，价格和余量随库存更新。", "Build a move-in list from inventory on hand. Prices and availability are refreshed.")}</p></div>
    {actor?.role === "CUSTOMER" ? <>
      <div className="columns">
        <Panel title={t("入住需求", "Your move-in needs")}>
          <ActionForm command="plan" language={language} label={t("生成并保存清单", "Build and save plan")}>
            <Area name="needs" label={t("描述学习、生活需要和优先选购的商品（请勿填个人信息）", "Study needs, lifestyle and priorities (omit personal information)")} required />
            <div className="fields">
              <DecimalInput name="budget" label={t("预算（元）", "Budget (¥)")} required />
              <Input name="arrival" label={t("到校时间", "Arrival date")} type="date" />
              <Input name="stay" label={t("入住时长", "Length of stay")} />
              <Input name="season" label={t("季节", "Season")} />
              <Input name="accommodation" label={t("住宿类型", "Accommodation type")} />
              <Input name="belongings" label={t("已有物品", "Things you already own")} />
            </div>
          </ActionForm>
        </Panel>
        <Panel title={t("已保存清单", "Saved plans")}>{saved.length ? <ul>{saved.map(row => <li key={row.id}><Link href={"/planner?plan=" + row.id}>{localDate(row.createdAt, language)}</Link></li>)}</ul> : <Empty language={language} />}
          <h3>{t("缺货需求", "Request an unavailable item")}</h3>
          <ActionForm command="demand" language={language} label={t("登记需求", "Record request")}><Input label={t("想找的商品", "Item you need")} name="description" required /></ActionForm>
        </Panel>
      </div>
      {parsed.success && input.success && <Panel title={t("清单建议", "Recommended items")}>
        <p className="meta">{parsed.data.assisted ? t("AI 辅助筛选 · 价格经库存复核", "AI-assisted selection · prices checked against inventory") :
          t("库存匹配模式 · 使用在库商品和预算", "Inventory matching · based on stock and budget")}</p>
        <p>{t("合计", "Total")} · <strong>{money(fit.total, language)}</strong>　{t("剩余预算", "Remaining budget")} · {money(fit.remaining, language)}</p>
        {fit.selected.length ? <div className="product-grid">{fit.selected.map(row => <div key={row.id}>
          <ItemCard listing={row} language={language} />
          <p className="meta">{t("按品类、当前库存和预算匹配", "Matched by category, current availability and budget")}</p>
          <ActionForm inline command="cart" language={language} label={t("加入购物车", "Add to cart")}>{hidden("target", row.id)}{hidden("include", "true")}</ActionForm>
        </div>)}</div> : <Empty language={language} />}
        {fit.selected.length > 0 && <ActionForm inline command="bundle" language={language} label={t("整套加入购物车", "Add bundle to cart")}>
          {fit.selected.map(row => <input key={row.id} type="hidden" name="listingIds" value={row.id} />)}
        </ActionForm>}
        {(parsed.data.missing.length > 0 || categories.length > 0 || fit.selected.length < ids.length) && <p>
          {t("暂缺或需另行确认", "Unavailable or needs review")} · {[...parsed.data.missing, ...categories.map(row => t(row.zh, row.en))].join(" · ")}
          {fit.selected.length < ids.length && t(" 部分已保存商品目前无法加入清单。", " Some saved items are currently unavailable or above budget.")}
        </p>}
        <Link href="/market">{t("浏览其他商品", "Browse alternatives")} ↗</Link>
      </Panel>}
    </> : <Link className="button" href="/login">{t("登录后保存入住清单", "Sign in to save a dorm plan")}</Link>}
  </section>;
}
