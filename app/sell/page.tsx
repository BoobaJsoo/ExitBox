import Link from "next/link";
import { randomUUID } from "node:crypto";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { locale, translator } from "@/lib/locale";
import { hidden, Input, Panel } from "@/components/common";
import { ActionForm, SellingFields } from "../ui";
import { autoBuybackDays, autoBuybackPercent, consignmentPolicyVersion } from "@/lib/policies";
import ClearanceForm from "./clearance-form";

export default async function Sell({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const [language, query] = await Promise.all([locale(), searchParams]);
  const t = translator(language);
  const service = query.service === "consignment" || query.service === "clearance" ? query.service : null;
  return <section className="wrap page"><div className="page-heading"><h1>{t("我要出售", "Sell your items")}</h1>
    <p>{t("选择一种出售方式开始。", "Choose a service to get started.")}</p>
    <Link className="text-link" href="/selling">{t("查看我的出售", "My selling requests")} ↗</Link></div>
    <nav className="sell-services" aria-label={t("出售方式", "Selling service")}>
      <Link href="/sell?service=consignment" aria-current={service === "consignment" ? "page" : undefined}>
        <strong>{t("委托寄卖", "Smart Sell")}</strong><span>{t("由 ExitBox 负责质检、上架和交付。", "ExitBox handles inspection, listing and handover.")}</span>
      </Link>
      <Link href="/sell?service=clearance" aria-current={service === "clearance" ? "page" : undefined}>
        <strong>{t("快速清仓", "Quick Exit")}</strong><span>{t("按批提交生活用品，确认报价后预约上门。", "Submit household items in lots and book pickup after accepting an offer.")}</span>
      </Link>
    </nav>
    {service === "consignment" && <ConsignmentForm />}
    {service === "clearance" && <ClearanceForm />}
  </section>;
}

async function ConsignmentForm() {
  const [actor, language, categories] = await Promise.all([currentUser(), locale(), db.category.findMany({ orderBy: { slug: "asc" } })]);
  const t = translator(language);
  return <section><h2>{t("委托寄卖", "Smart Sell")}</h2>
    {actor?.role === "CUSTOMER" ? <>
      <Panel id="ai" title={t("AI 拍照出售", "AI Snap & Sell")}>
        <div className="columns">
        {(["snap", "receipt"] as const).map(command => <ActionForm key={command} command={command} language={language}
          label={command === "snap" ? t("识别商品照片", "Analyze an item photo") : t("提取购入凭证", "Extract receipt details")}>
          <Input label={command === "snap" ? t("商品照片", "Item photo") : t("已遮盖个人信息的凭证", "Receipt with personal details redacted")} name="image" type="file" required />
          <label className="check"><input type="checkbox" name="consent" required />{t("同意将此图片发送给智谱 AI 处理。", "I consent to sending this image to Zhipu AI for analysis.")}</label>
        </ActionForm>)}
        </div>
      </Panel>
      <Panel title={t("填写出售申请", "Selling request")}>
        <ActionForm command="sell" language={language} label={t("提交申请", "Submit request")} terms={{ version: consignmentPolicyVersion, content: <>
          <h2>{t("寄卖条款", "Consignment terms")}</h2>
          <p>{t("先审核资料与实物，再由你确认最终报价、佣金和费用。", "You confirm the final quote, commission and fees after review and inspection.")}</p>
          <p>{t(`从首次上架起满 ${autoBuybackDays} 天仍未售出时，ExitBox 自动按你确认的最终报价的 ${autoBuybackPercent}% 收购。收购款不扣寄卖佣金，由后台登记待付款，实际付款后更新状态。`, `After ${autoBuybackDays} days from first publication, ExitBox automatically buys unsold items for ${autoBuybackPercent}% of your accepted final quote. No consignment commission is deducted. The payment is recorded as due until sent.`)}</p>
          <p>{t("收购金额四舍五入到分，最低 0.01 元。", "The buyout is rounded to the nearest fen, with a minimum of ¥0.01.")}</p>
          <p>{t("已有买家订单时，先等该订单完成或取消。", "If a buyer already has an active order, ExitBox waits for fulfillment or cancellation.")}</p>
        </> }}>
          {hidden("submissionKey", randomUUID())}<SellingFields language={language} categories={categories} />
        </ActionForm>
      </Panel>
    </> : <Panel id="ai" title={t("开始登记", "Start a request")}><Link className="button" href={actor ? "/ops" : "/login"}>{actor ? t("前往运营后台", "Open operations") : t("登录后登记或使用 AI", "Sign in to register items or use AI")}</Link></Panel>}
  </section>;
}
