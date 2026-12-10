import Link from "next/link";
import { locale, translator } from "@/lib/locale";

export default async function Guide() {
  const t = translator(await locale());
  const faq = [
    [t("谁决定价格？", "Who sets the price?"), t("ExitBox 员工人工评估。你可在交接前查看初步报价，在质检后决定是否接受最终协议。", "ExitBox staff prepare every quote. Review the preliminary offer before handover and decide on the final agreement after inspection.")],
    [t("可以提前下单吗？", "Can I order in advance?"), t("可以选购已在库的商品，并预约未来可用的自提时段。校园配送需要审核并确认报价。", "You can buy items already in stock and choose a future collection slot. Campus delivery requires staff approval and your acceptance of the fee.")],
    [t("如何付款？", "How do payments work?"), t("订单页面提供付款说明。管理员确认实际到账后更新状态。", "Payment instructions appear on the order page. An administrator updates the status after confirming receipt.")],
    [t("寄卖到期怎么办？", "What happens when a consignment expires?"), t("到期后不接受新订单。ExitBox 会联系卖家，依据已确认的协议人工处理。", "New orders stop at expiry. ExitBox contacts the seller and handles the item according to the accepted agreement.")],
    [t("与学校有官方关系吗？", "Is ExitBox affiliated with the university?"), t("ExitBox 是独立服务，与北京大学无官方隶属关系。", "ExitBox is an independent service with no official affiliation with Peking University.")]
  ];
  return <section className="wrap narrow page"><h1>{t("服务指南", "How it works")}</h1>
    <ol className="steps">
      <li><h2>{t("登记物品", "Submit your items")}</h2><p>{t("上传照片并选择寄卖或快速清仓。逐件查看人工报价。", "Upload photos, choose consignment or buyback, and review a manual quote for each item.")}</p></li>
      <li><h2>{t("交接和质检", "Handover and inspection")}</h2><p>{t("预约自送或取件。员工检查实物后，你可确认最终报价。", "Book drop-off or pickup. Staff inspect the item before you confirm the final quote.")}</p></li>
      <li><h2>{t("上架与交付", "Listing and handover")}</h2><p>{t("合格商品入库、上架。买家付款确认后按预约自提或配送。", "Eligible inventory goes on the shelf. Buyers collect or receive items after payment is verified.")}</p></li>
    </ol>
    <Link className="button" href="/sell">{t("开始出售", "Start selling")}</Link>
    <h2 className="section">{t("常见问题", "FAQ")}</h2>
    {faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
  </section>;
}
