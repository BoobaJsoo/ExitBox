import Link from "next/link";
import { collectionPoint } from "@/lib/policies";
import { notFound } from "next/navigation";
import { userRequired } from "@/lib/auth";
import { db } from "@/lib/db";
import { locale, status, translator } from "@/lib/locale";
import { localDate, money } from "@/lib/rules";
import { settings } from "@/lib/selling";
import { DecimalInput, hidden, Input, Panel, Slots, Tag } from "@/components/common";
import { ActionForm } from "@/app/ui";

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const [actor, language, { id }, cfg] = await Promise.all([userRequired(), locale(), params, settings()]);
  const t = translator(language);
  const order = await db.order.findFirst({ where: { id, ...(actor.role === "CUSTOMER" ? { buyerId: actor.id } : {}) }, include: {
    fulfillmentByorder: { include: { slot: true } }, orderLineByorder: { include: { listing: true } },
    paymentByorder: true, refundByorder: true, afterSale: true, assetByorder: { select: { id: true } }
  } });
  if (!order) notFound();
  const shipping = order.fulfillmentByorder;
  const slots = await db.slot.findMany({ where: { purpose: shipping?.kind ?? "COLLECTION", startsAt: { gt: new Date() } }, orderBy: { startsAt: "asc" } });
  const isBuyer = actor.id === order.buyerId;
  const open = order.state === "OPEN" && order.expiresAt > new Date();
  const timeline = await db.audit.findMany({ where: { entityId: id, action: { in: [
    "order.created", "order.expired", "order.cancelled", "order.refund_requested", "payment.evidence_uploaded", "payment.verified",
    "refund.confirmed", "delivery.quoted", "delivery.accepted", "fulfillment.completed", "fulfillment.failed", "fulfillment.missed", "fulfillment.rescheduled"
  ] } }, select: { id: true, action: true, createdAt: true }, orderBy: { createdAt: "asc" } });
  const labels: Record<string, string> = {
    "order.created": t("提交订单", "Order placed"), "order.expired": t("库存预留到期", "Reservation expired"),
    "order.cancelled": t("订单取消", "Order cancelled"), "order.refund_requested": t("申请退款", "Refund requested"),
    "payment.evidence_uploaded": t("上传付款凭证", "Payment evidence uploaded"), "payment.verified": t("确认到账", "Payment verified"),
    "refund.confirmed": t("确认退款", "Refund confirmed"), "delivery.quoted": t("配送报价", "Delivery quoted"),
    "delivery.accepted": t("确认配送费用", "Delivery fee accepted"), "fulfillment.completed": t("完成交付", "Handover completed"),
    "fulfillment.failed": t("交付未完成", "Handover failed"), "fulfillment.missed": t("错过预约", "Appointment missed"),
    "fulfillment.rescheduled": t("交付改约", "Handover rescheduled")
  };
  return <section className="wrap page"><div className="page-heading"><Link href={isBuyer ? "/orders" : "/ops?view=orders"}>← {t("订单列表", "Orders")}</Link>
    <h1>{t("订单详情", "Order details")}</h1><p>{order.id} · <Tag language={language} value={!open && order.state === "OPEN" ? "EXPIRED" : order.state} />
    {order.demo && <span className="demo">{t("演示订单", "Demo order")}</span>}</p></div>
    <div className="columns">
      <Panel title={t("商品与金额", "Items and total")}>
        {order.orderLineByorder.map(line => <p className="row record" key={line.id}><span>{t(line.listing.titleZh, line.listing.titleEn)}</span><strong>{money(line.price, language)}</strong></p>)}
        <p>{t("已确认配送费", "Accepted delivery fee")} · {money(order.deliveryFee, language)}</p>
        <p className="price">{money(order.subtotal + order.deliveryFee, language)}</p>
        {open && <p className="meta">{t("预留至", "Reserved until")} · {localDate(order.expiresAt, language)}</p>}
        {(open || order.state === "PAID") && (isBuyer || actor.role === "ADMIN") && <ActionForm inline command="cancel" language={language}
          label={open ? t("取消订单", "Cancel order") : t("申请退款", "Request refund")}
          confirm={t("确认提交此操作？", "Submit this cancellation or refund request?")}>{hidden("target", id)}</ActionForm>}
      </Panel>
      <Panel title={t("交付预约", "Handover")}>
        {shipping && <>
          <p>{status(shipping.kind, language)} · {status(shipping.state, language)}</p>
          {shipping.slot && <p>{localDate(shipping.slot.startsAt, language)} · {shipping.kind === "COLLECTION" ? t(...collectionPoint) : shipping.slot.point}</p>}
          {shipping.address && <p>{shipping.address}</p>}
          {(isBuyer || actor.role !== "CUSTOMER") && <p>{t("交付编号", "Handover reference")} · <strong>{shipping.reference}</strong></p>}
          {open && shipping.kind === "DELIVERY" && shipping.state === "QUOTED" && isBuyer && <ActionForm command="deliveryAccept" language={language} label={t("接受配送报价", "Accept delivery quote")}>
            {hidden("target", id)}{hidden("fee", shipping.quotedFee ?? 0)}{hidden("slotId", shipping.slotId ?? "")}
            <p>{t("配送报价", "Quoted delivery fee")} · {money(shipping.quotedFee ?? 0, language)}</p>
          </ActionForm>}
          {open && shipping.kind === "DELIVERY" && ["REQUESTED", "QUOTED"].includes(shipping.state) && !isBuyer && <ActionForm command="deliveryQuote" language={language} label={t("确认服务范围并报价", "Confirm eligibility and quote delivery")}>
            {hidden("target", id)}<Slots label={t("可提供的时段", "Offered delivery slot")} slots={slots} language={language} />
            <DecimalInput label={t("报价（元）", "Fee (¥)")} name="quotedFee" min={0} required />
          </ActionForm>}
          {((open || order.state === "PAID") && shipping.kind === "COLLECTION" || order.state === "PAID" && !isBuyer) && slots.length > 0 &&
            <ActionForm command="reschedule" language={language} label={t("改约", "Reschedule")}>
              {hidden("target", id)}<Slots label={t("新时段", "New slot")} slots={slots} language={language} />
            </ActionForm>}
          {order.state === "PAID" && shipping.state === "SCHEDULED" && !isBuyer &&
            <ActionForm command="fulfill" language={language} label={t("记录交付结果", "Record handover result")}>
              {hidden("target", id)}
              <Input name="reference" label={t("核对买家提供的交付编号", "Verify the buyer’s handover reference")} required />
              <label>{t("结果", "Outcome")}<select name="outcome"><option value="COMPLETED">{t("已实际交付", "Handed over")}</option><option value="FAILED">{t("交付失败", "Handover failed")}</option></select></label>
            </ActionForm>}
        </>}
      </Panel>
      <Panel title={t("线下付款与退款", "Offline payment and refunds")}>
        {order.demo ? <p className="demo">{t("演示付款模式。请勿汇款。", "Demonstration payment mode. Do not transfer money.")}</p> :
          <p>{cfg.paymentInstructions || t("付款说明尚未配置，请联系 ExitBox。", "Payment instructions are pending. Contact ExitBox.")}</p>}
        {order.paymentByorder && <p>{t("已核实到账", "Payment verified")} · {money(order.paymentByorder.amount, language)} · {localDate(order.paymentByorder.createdAt, language)}</p>}
        {order.refundByorder && <p>{t("已确认退款", "Refund confirmed")} · {money(order.refundByorder.amount, language)} · {localDate(order.refundByorder.createdAt, language)}</p>}
        {(isBuyer || actor.role === "ADMIN") && order.assetByorder.map(file => <p key={file.id}><a href={"/media/" + file.id}>{t("查看付款凭证", "View payment evidence")}</a></p>)}
        {open && isBuyer && shipping?.state === "SCHEDULED" &&
          <ActionForm command="evidence" language={language} label={t("上传付款凭证", "Upload payment evidence")}>
            {hidden("target", id)}<Input name="evidence" label={t("付款截图（可选）", "Payment screenshot (optional)")} type="file" required />
          </ActionForm>}
        {actor.role === "ADMIN" && (open && shipping?.state === "SCHEDULED" || order.state === "REFUND_PENDING") &&
          <ActionForm command={order.state === "REFUND_PENDING" ? "refund" : "payment"} language={language}
            confirm={t("请确认款项已实际到账或退回。演示订单请使用演示凭号。", "Confirm the funds actually arrived or were returned. Use a demo reference for demo orders.")}
            label={order.state === "REFUND_PENDING" ? t("确认已退款", "Confirm refund sent") : t("确认已到账", "Verify received payment")}>
            {hidden("target", id)}<DecimalInput name="amount" label={t("核实金额（元）", "Verified amount (¥)")} value={order.subtotal + order.deliveryFee} required />
            <Input name="reference" label={t("凭号", "Reference")} required />
            {order.state === "REFUND_PENDING" && <Input name="reason" label={t("退款原因", "Refund reason")} required />}
          </ActionForm>}
      </Panel>
      <Panel title={t("处理时间线", "Order timeline")}><ol>{timeline.map(entry => <li key={entry.id}>{labels[entry.action]} · {localDate(entry.createdAt, language)}</li>)}</ol>
        {order.state === "FULFILLED" && <div className="inset">
          <h3>{t("售后问题", "After-sales issue")}</h3>
          {order.afterSale && <p>{order.afterSale.reason} · {order.afterSale.resolution ?? t("待处理", "Open")}</p>}
          {isBuyer && !order.afterSale && <ActionForm command="afterSale" language={language} label={t("登记售后问题", "Report an after-sales issue")}>
            {hidden("target", id)}<Input name="note" label={t("问题说明", "Describe the issue")} required />
          </ActionForm>}
          {actor.role === "ADMIN" && order.afterSale && !order.afterSale.resolvedAt &&
            <ActionForm command="resolveAfterSale" language={language} label={t("确认问题已处理", "Resolve issue")}>
              {hidden("target", id)}<Input name="note" label={t("处理结果", "Resolution")} required />
            </ActionForm>}
        </div>}
      </Panel>
    </div>
  </section>;
}
