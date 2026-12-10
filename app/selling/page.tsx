import Link from "next/link";
import { userRequired } from "@/lib/auth";
import { db } from "@/lib/db";
import { locale, status, translator } from "@/lib/locale";
import { commission, inventoryCode, localDate, money } from "@/lib/rules";
import { Empty, hidden, Input, Panel, Select, Slots, Tag } from "@/components/common";
import { ActionForm } from "../ui";
import { autoBuybackFen } from "@/lib/policies";

export default async function Selling() {
  const [actor, language] = await Promise.all([userRequired(), locale()]);
  const t = translator(language);
  const [requests, bookings, slots, payments] = await Promise.all([
    db.saleRequest.findMany({ where: { sellerId: actor.id, itemByrequest: { some: { quantity: null } } }, orderBy: { createdAt: "desc" }, include: {
      itemByrequest: { where: { quantity: null }, include: { category: true, assetByitem: true, consignmentByitem: { include: { expiryTaskByconsignment: true } }, acquisitionByitem: true, inventoryByitem: true,
        pickupItemByitem: { include: { pickup: true } }, inspectionByitem: { orderBy: { createdAt: "desc" }, take: 1 },
        quoteByitem: { orderBy: { version: "desc" }, include: { quoteDecisionByquote: true } } } }
    } }),
    db.pickup.findMany({ where: { sellerId: actor.id, pickupItemBypickup: { some: { item: { quantity: null } } } }, include: { slot: true, pickupItemBypickup: { include: { item: true } } }, orderBy: { createdAt: "desc" } }),
    db.slot.findMany({ where: { purpose: { in: ["PICKUP_HOME", "PICKUP_DROP"] }, startsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" } }),
    db.settlement.findMany({ where: { sellerId: actor.id }, include: { orderLine: { include: { listing: true } } } })
  ]);
  const allItems = requests.flatMap(row => row.itemByrequest);
  const eligible = allItems.filter(item => !item.inventoryByitem && item.quoteByitem[0]?.stage === "PRELIMINARY" &&
    item.quoteByitem[0].quoteDecisionByquote?.decision === "ACCEPTED" && !item.pickupItemByitem.some(row => row.pickup.status === "BOOKED"));
  return <section className="wrap page"><div className="page-heading"><h1>{t("我的出售", "My selling activity")}</h1>
    <div className="actions"><Link href="/sell" className="button">{t("新建申请", "New request")}</Link><Link href="/clearance">{t("我的快速清仓", "My Quick Exit lots")}</Link></div></div>
    <div className="actions account-links"><a href="#requests">{t("申请与报价", "Requests and quotes")}</a><a href="#pickups">{t("取件预约", "Pickup bookings")}</a><a href="#earnings">{t("结算与收益", "Settlements and earnings")}</a></div>
    <Panel id="pickups" title={t("取件与自送预约", "Pickup and drop-off")}>
      {eligible.length && slots.length ? <ActionForm command="book" language={language} label={t("预约交接", "Book handover")}>
        <fieldset><legend>{t("选择已接受报价的商品", "Choose items with accepted quotes")}</legend>
        {eligible.map(item => <label className="check" key={item.id}><input type="checkbox" name="itemIds" value={item.id} />{t(item.titleZh, item.titleEn ?? item.titleZh)}</label>)}</fieldset>
        <div className="fields"><Slots label={t("交接时段", "Handover slot")} slots={slots} language={language} />
        <Input name="contact" label={t("联系方式", "Contact details")} required />
        <Input name="address" label={t("上门取件地址", "Pickup address")} />
        <Input name="notes" label={t("备注", "Notes")} /></div>
      </ActionForm> : <Empty language={language}>{t("有已接受的初步报价和空余时段时可预约。", "Booking requires an accepted preliminary quote and an available slot.")}</Empty>}
      {bookings.map(row => <details key={row.id}><summary>{status(row.status, language)} · {localDate(row.slot.startsAt, language)} · {row.slot.point}</summary>
        <p>{row.pickupItemBypickup.map(line => t(line.item.titleZh, line.item.titleEn ?? line.item.titleZh)).join("、")}</p>
        {row.status === "BOOKED" && <><ActionForm inline command="pickup" language={language} label={t("取消预约", "Cancel booking")}>{hidden("target", row.id)}{hidden("outcome", "CANCELLED")}</ActionForm>
          <ActionForm command="book" language={language} label={t("改约", "Reschedule")}>{hidden("previousId", row.id)}
            {row.pickupItemBypickup.map(line => <input type="hidden" key={line.id} name="itemIds" value={line.itemId} />)}
            {hidden("contact", row.contact)}{hidden("address", row.address ?? "")}{hidden("notes", row.notes ?? "")}
            <Slots label={t("新时段", "New slot")} slots={slots} language={language} />
          </ActionForm></>}
      </details>)}
    </Panel>
    <Panel id="requests" title={t("申请、报价和商品状态", "Requests, quotes and item status")}>
      {requests.length === 0 && <Empty language={language} />}
      {requests.map(request => <article key={request.id} className="record"><p className="meta">{localDate(request.createdAt, language)} · {request.id}</p>
        {request.itemByrequest.map(item => <div className="inset" id={item.id} key={item.id}>
          <h3>{t(item.titleZh, item.titleEn ?? item.titleZh)}</h3>
          <p className="meta">{t(item.category.zh, item.category.en)} · {t(item.typeName, item.typeNameEn ?? item.typeName)}</p>
          <div className="actions">
          <Tag value={item.service} language={language} /><Tag value={item.review} language={language} />
          {item.inventoryByitem && <Tag value={item.inventoryByitem.custody} language={language} />}
          {item.consignmentByitem && <Tag value={item.consignmentByitem.expiresAt <= new Date() && item.consignmentByitem.state === "ACTIVE" ? "EXPIRED" : item.consignmentByitem.state} language={language} />}</div>
          {item.reviewNote && <p>{item.reviewNote}</p>}
          {item.review === "NEEDS_INFO" && <ActionForm command="reply" language={language} label={t("补充资料", "Send additional details")}>
            {hidden("target", item.id)}<Input name="note" label={t("补充说明", "Additional information")} required />
          </ActionForm>}
          {item.inventoryByitem && <p className="meta">{inventoryCode(item.inventoryByitem.sequence)} · {localDate(item.inventoryByitem.arrivedAt, language)}</p>}
          {item.inspectionByitem[0] && <p>{t("质检", "Inspection")} · {status(item.inspectionByitem[0].result, language)} · {localDate(item.inspectionByitem[0].createdAt, language)}</p>}
          {item.consignmentByitem && <p>{request.termsAcceptedAt && !item.consignmentByitem.firstPublishedAt ? t("首次上架后开始计算寄卖期限", "The consignment period starts at first publication") :
            t("寄卖到期", "Consignment expiry") + " · " + localDate(item.consignmentByitem.expiresAt, language)}</p>}
          {item.consignmentByitem?.expiryTaskByconsignment?.automaticAmount && !item.acquisitionByitem &&
            <p>{t("自动收购款待支付", "Automatic buyout payment due")} · {money(item.consignmentByitem.expiryTaskByconsignment.automaticAmount, language)}</p>}
          {item.acquisitionByitem && <p>{t("回收款已确认", "Buyback payment confirmed")} · {money(item.acquisitionByitem.amount, language)}</p>}
          <div>{item.assetByitem.filter(a => a.kind === "RECEIPT").map(a => <Link key={a.id} href={"/media/" + a.id}>{t("购入凭证", "Purchase evidence")}</Link>)}</div>
          {item.quoteByitem.map((quote, index) => <details key={quote.id} open={index === 0}>
            <summary>{status(quote.stage, language)} V{quote.version} · {money(quote.price, language)} {quote.quoteDecisionByquote && " · " + status(quote.quoteDecisionByquote.decision, language)}</summary>
            <dl><div><dt>{t("有效期至", "Valid until")}</dt><dd>{localDate(quote.validUntil, language)}</dd></div>
            {item.service === "CONSIGN" && <>
              <div><dt>{t("佣金 / 约定费用", "Commission / agreed fees")}</dt><dd>{quote.commissionBps / 100}% · {money(quote.fee, language)}</dd></div>
              <div><dt>{t("预计收益", "Estimated earnings")}</dt><dd>{money(quote.price - commission(quote.price, quote.commissionBps) - quote.fee, language)}</dd></div>
              <div><dt>{t("最低售价 / 寄卖天数", "Minimum price / consignment days")}</dt><dd>{money(quote.minimum, language)} · {quote.durationDays}</dd></div>
              <div><dt>{t("到期处理", "Expiry handling")}</dt><dd>{request.termsAcceptedAt ? t("按最终报价 40% 自动收购", "Automatic buyout at 40% of final quote") +
                (quote.stage === "FINAL" ? " · " + money(autoBuybackFen(quote.price), language) : "") :
                status(quote.expiryMethod, language) + (quote.guarantee !== null ? " · " + money(quote.guarantee, language) : "")}</dd></div>
            </>}
            </dl>
            <p>{quote.notes} {quote.adjustment}</p>
            {!index && !quote.quoteDecisionByquote && quote.validUntil > new Date() && item.review !== "REJECTED" && <ActionForm command="decision" language={language} label={t("提交决定", "Submit decision")}>
              {hidden("target", item.id)}{hidden("quoteId", quote.id)}
              <Select name="decision" label={t("报价决定", "Quote decision")} options={["REJECTED", "ACCEPTED"].map(value => [value,
                value === "ACCEPTED" && quote.stage === "FINAL" ? t("接受最终报价及协议条款", "Accept final quote and agreement terms") : status(value, language)])} />
            </ActionForm>}
          </details>)}
        </div>)}</article>)}
    </Panel>
    <Panel id="earnings" title={t("结算与收益", "Settlements and earnings")}>
      {payments.length ? <ul>{payments.map(row => <li key={row.id}>{t(row.orderLine.listing.titleZh, row.orderLine.listing.titleEn)} · {money(row.amount, language)} · {row.paidAt ? t("已结算", "Settled") : t("待结算", "Pending settlement")}</li>)}</ul> : <Empty language={language} />}
    </Panel>
  </section>;
}
