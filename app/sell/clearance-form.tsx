import Link from "next/link";
import { randomUUID } from "node:crypto";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { locale, status, translator } from "@/lib/locale";
import { localDate, money } from "@/lib/rules";
import { DecimalInput, hidden, Input, Panel, Select, Slots } from "@/components/common";
import { ActionForm } from "../ui";

export default async function ClearanceForm() {
  const [actor, language] = await Promise.all([currentUser(), locale()]);
  const t = translator(language);
  if (actor?.role !== "CUSTOMER") return <Panel title={t("快速清仓", "Quick Exit")}><Link href={actor ? "/ops" : "/login"}>{actor ? t("进入运营后台", "Open operations") : t("登录后提交", "Sign in to submit")}</Link></Panel>;
  const now = new Date();
  const [items, categories, slots] = await Promise.all([
    db.item.findMany({ where: { quantity: { not: null }, withdrawnAt: null, request: { sellerId: actor.id } },
      orderBy: { request: { createdAt: "desc" } }, include: {
        assetByitem: { where: { kind: "ITEM" }, select: { id: true }, take: 1 },
        quoteByitem: { take: 1, orderBy: { version: "desc" }, include: { quoteDecisionByquote: true } },
        inventoryByitem: true, acquisitionByitem: true,
        pickupItemByitem: { where: { pickup: { status: "BOOKED" } }, include: { pickup: { include: { slot: true } } } }
      } }),
    db.category.findMany({ orderBy: { slug: "asc" } }),
    db.slot.findMany({ where: { purpose: "PICKUP_HOME", startsAt: { gt: now } }, orderBy: { startsAt: "asc" } })
  ]);
  const ready = items.filter(item => !item.inventoryByitem && !item.pickupItemByitem.length && (!item.bestBefore || item.bestBefore > now) && item.quoteByitem[0]?.quoteDecisionByquote?.decision === "ACCEPTED");
  const expiryDate = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "Asia/Shanghai" });
  const headings = [t("照片及商品", "Photo and item"), t("数量", "Quantity"), t("成色", "Condition"), t("有效期限", "Best before"), t("期望总价", "Asking total"), t("清仓报价", "Offer"), t("状态", "Status"), t("操作", "Actions")];
  return <>
    <h2>{t("快速清仓", "Quick Exit")}</h2>
    <p>{t("逐行登记生活用品。每行填写整批的期望总价。接受报价后统一预约上门清点。", "Add household items by lot, entering the total asking price for each lot. Accept offers before booking a pickup.")}</p>
    <Panel title={t("我的清仓清单", "My clearance list")}>
      <div className="table-wrap"><table><thead><tr>{headings.map(heading => <th scope="col" key={heading}>{heading}</th>)}</tr></thead><tbody>
        {!items.length && <tr><td colSpan={headings.length}>{t("清单为空。请在下面填写第一件商品。", "Your list is empty. Add your first item below.")}</td></tr>}
        {items.map(item => {
          const quote = item.quoteByitem[0];
          const expired = !!item.bestBefore && item.bestBefore <= now;
          const booked = item.pickupItemByitem[0]?.pickup;
          return <tr key={item.id} id={item.id}>
            <td>{item.assetByitem[0] && <div className="cart-photo"><img src={"/media/" + item.assetByitem[0].id} alt="" /></div>}
              <strong>{item.titleZh}</strong><p className="meta">{item.typeName}{item.brand ? " / " + item.brand : ""}</p></td>
            <td>{item.quantity}</td><td>{item.condition === "NEW" ? t("全新", "New") : t("使用过", "Used")}</td>
            <td>{item.bestBefore ? expiryDate.format(+item.bestBefore - 1) : "—"}</td>
            <td>{money(item.expectedPrice ?? 0, language)}</td><td>{quote ? money(quote.price, language) : "—"}</td>
            <td>{item.acquisitionByitem ? t("已付款", "Paid") : item.inventoryByitem ? t("已交接", "Handed over") : booked ? localDate(booked.slot.startsAt, language) :
              expired ? t("有效期已过", "Expired") : quote ? quote.quoteDecisionByquote ? status(quote.quoteDecisionByquote.decision, language) : quote.validUntil <= now ? t("报价已过期", "Quote expired") : t("待确认报价", "Awaiting decision") :
              status(item.review, language)}</td>
            <td>{quote && !expired && !quote.quoteDecisionByquote && quote.validUntil > now && item.review !== "REJECTED" &&
              <ActionForm command="decision" language={language} label={t("接受报价", "Accept offer")} inline>{hidden("target", item.id)}{hidden("quoteId", quote.id)}{hidden("decision", "ACCEPTED")}</ActionForm>}
              {!item.inventoryByitem && !booked && <ActionForm command="withdrawClearance" language={language} label={t("移出清单", "Remove from list")} inline
                confirm={t("确定不出售这一批商品？", "Remove this lot from your clearance request?")}>{hidden("target", item.id)}</ActionForm>}
              {booked && <ActionForm command="pickup" language={language} label={t("取消预约", "Cancel pickup")} inline>{hidden("target", booked.id)}{hidden("outcome", "CANCELLED")}</ActionForm>}</td>
          </tr>;
        })}
      </tbody></table></div>
    </Panel>
    {ready.length > 0 && <Panel title={t("预约上门清点", "Book a pickup")}>
      <ActionForm command="book" language={language} label={t("确认预约", "Book pickup")} disabled={!slots.length}>
        <fieldset><legend>{t("选择已同意报价的商品", "Select accepted lots")}</legend>
          {ready.map(item => <label className="check" key={item.id}><input type="checkbox" name="itemIds" value={item.id} />{item.titleZh}</label>)}</fieldset>
        <Slots label={t("上门时段", "Pickup time")} slots={slots} language={language} />
        <Input name="address" label={t("上门地址", "Pickup address")} required /><Input name="contact" label={t("联系方式", "Contact")} required />
      </ActionForm>
    </Panel>}
    <Panel title={t("添加清仓商品", "Add a clearance item")}>
      <ActionForm command="clearance" language={language} label={t("加入清单并送审", "Add to list and submit for review")} resetOnSuccess>
        {hidden("submissionKey", randomUUID())}
        <div className="fields">
          <Input name="photo" label={t("商品照片", "Item photo")} type="file" required />
          <Input name="titleZh" label={t("商品名称", "Item name")} required />
          <Select name="categoryId" label={t("品类", "Category")} options={categories.map(category => [category.id, t(category.zh, category.en)])} />
          <Input name="typeName" label={t("类型", "Item type")} required />
          <Input name="brand" label={t("品牌（可选）", "Brand (optional)")} />
          <Input name="quantity" label={t("数量", "Quantity")} type="number" value={1} min={1} max={99} required />
          <Select name="condition" label={t("状态", "Condition")} options={[["GOOD", t("使用过", "Used")], ["NEW", t("全新", "New")]]} />
          <Input name="bestBefore" label={t("有效期限（如适用）", "Best-before date (if applicable)")} type="date" />
          <DecimalInput name="expectedPrice" label={t("期望总价（元）", "Asking total (¥)")} required />
        </div>
      </ActionForm>
    </Panel>
  </>;
}
