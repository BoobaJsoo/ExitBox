import Link from "next/link";
import { db } from "@/lib/db";
import { aiFeatureSettings } from "@/lib/ai";
import { loadMarketReferences } from "@/lib/market-reference";
import { feedback } from "@/lib/locale-client";
import { OpsTable } from "./table";
import { History } from "./warehouse";
import { settings } from "@/lib/selling";
import { locale, status, translator, type Locale } from "@/lib/locale";
import { localDate, money } from "@/lib/rules";
import { DecimalInput, Area, Empty, hidden, Input, Panel, Select, Tag } from "@/components/common";
import { ActionForm } from "../ui";

export function AdminView({ view, language }: { view: string; language: Locale }) {
  switch (view) {
    case "finance": return <Finance language={language} />;
    case "expiry": return <Expiry language={language} />;
    case "reference": return <References language={language} />;
    case "configuration": return <Configuration language={language} />;
    case "ai": return <AiUsage language={language} />;
    case "audit": return <Audit language={language} />;
    default: return null;
  }
}
async function Finance({ language }: { language: Locale }) {
  const t = translator(language);
  const [lines, payments, settlements, acquisitions, refunds, expenses] = await Promise.all([
    db.orderLine.findMany({ where: { order: { state: "FULFILLED" } }, select: {
      price: true, commission: true, fee: true, consignmentId: true,
      inventory: { select: { item: { select: { acquisitionByitem: { select: { amount: true } } } } } }
    } }),
    db.order.findMany({ where: { state: { in: ["OPEN", "REFUND_PENDING"] } }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.settlement.findMany({ orderBy: { eligibleAt: "desc" }, include: { seller: { select: { name: true } }, orderLine: { select: { orderId: true } } }, take: 100 }),
    db.acquisition.findMany({ orderBy: { createdAt: "desc" }, include: { item: true }, take: 100 }),
    db.refund.aggregate({ _sum: { amount: true } }), db.expense.aggregate({ _sum: { amount: true } })
  ]);
  const payable = await db.settlement.aggregate({ where: { paidAt: null }, _sum: { amount: true } });
  const gmv = lines.reduce((sum, row) => sum + row.price, 0);
  const commission = lines.reduce((sum, row) => sum + row.commission, 0);
  const fees = lines.reduce((sum, row) => sum + row.fee, 0);
  const owned = lines.reduce((sum, row) => sum + (row.consignmentId ? 0 : row.price), 0);
  const acquisitionCost = lines.reduce((sum, row) => sum + (row.consignmentId ? 0 : row.inventory.item.acquisitionByitem?.amount ?? 0), 0);
  return <>
    <Panel title={t("财务概览", "Financial overview")}>
      <div className="metric-grid">{[
        [t("已交付商品成交额", "Fulfilled merchandise GMV"), gmv], [t("寄卖佣金", "Consignment commission"), commission],
        [t("买断商品销售收入", "Buyback sales revenue"), owned], [t("已售买断商品收购成本", "Acquisition cost of sold items"), acquisitionCost],
        [t("卖家待付款", "Seller payables"), payable._sum.amount ?? 0], [t("已确认退款", "Confirmed refunds"), refunds._sum.amount ?? 0],
        [t("已登记运营费用", "Recorded operating expenses"), expenses._sum.amount ?? 0],
        [t("商品交易贡献（含约定费用）", "Merchandise contribution including agreed fees"), commission + fees + owned - acquisitionCost]
      ].map(([label, figure]) => <div key={label} className="metric"><span>{label}</span><strong>{money(Number(figure), language)}</strong></div>)}</div>
    </Panel>
    <Panel title={t("待核实付款与退款", "Payments and refunds to verify")}>{payments.length ? <OpsTable headings={[t("订单", "Order"), t("状态", "Status"), t("金额", "Amount"), t("记录类型", "Record type")]}
      actionLabel={t("操作", "Actions")} closeLabel={t("收起", "Close")} rows={payments.map(row => ({ id: row.id, cells: [row.id, status(row.state, language), money(row.subtotal + row.deliveryFee, language), row.demo ? t("演示", "Demo") : t("正式", "Operational")], action: <Link className="button small secondary" href={"/orders/" + row.id}>{t("查看订单", "View order")}</Link> }))} /> : <Empty language={language} />}</Panel>
    <Panel title={t("卖家结算", "Seller settlements")}>{settlements.length ? <OpsTable headings={[t("卖家", "Seller"), t("订单", "Order"), t("金额", "Amount"), t("状态", "Status"), t("结算时间", "Paid at")]}
      actionLabel={t("操作", "Actions")} closeLabel={t("收起", "Close")} rows={settlements.map(row => ({ id: row.id, label: t("处理结算", "Settle"), cells: [
        row.seller.name, <Link href={"/orders/" + row.orderLine.orderId}>{row.orderLine.orderId}</Link>, money(row.amount, language),
        row.paidAt ? t("已结算", "Settled") : t("可结算", "Eligible"), row.paidAt ? localDate(row.paidAt, language) : "—"
      ], details: !row.paidAt ? <ActionForm inline command="settle" language={language} label={t("确认已支付卖家", "Confirm seller paid")}
        confirm={t("确认线下结算已完成？", "Confirm the offline settlement was sent?")}>{hidden("target", row.id)}
        <Input name="reference" label={t("结算凭号", "Settlement reference")} required /></ActionForm> : undefined }))} /> : <Empty language={language} />}</Panel>
    <Panel title={t("回收款记录", "Buyback records")}>{acquisitions.length ? <History headings={[t("商品", "Item"), t("金额", "Amount"), t("付款凭号", "Payment reference"), t("时间", "Time")]} rows={acquisitions.map(row => ({ id: row.id, cells: [t(row.item.titleZh, row.item.titleEn ?? row.item.titleZh), money(row.amount, language), row.reference, localDate(row.createdAt, language)] }))} /> : <Empty language={language} />}</Panel>
    <Panel title={t("记录运营费用", "Record operating expense")}><ActionForm command="expense" language={language} label={t("保存费用", "Save expense")}>
      <Input name="description" label={t("说明", "Description")} required /><DecimalInput name="amount" label={t("金额（元）", "Amount (¥)")} required />
    </ActionForm></Panel>
  </>;
}
async function Expiry({ language }: { language: Locale }) {
  const t = translator(language);
  const [tasks, due] = await Promise.all([
    db.expiryTask.findMany({ orderBy: { createdAt: "desc" }, include: { consignment: { include: {
      item: { include: { quoteByitem: { orderBy: { version: "desc" }, take: 1, include: { quoteDecisionByquote: true } } } }, quote: true
    } } } }),
    db.consignment.count({ where: { state: "ACTIVE", expiresAt: { lte: new Date() } } })
  ]);
  return <Panel title={t("到期和预约处理", "Expiry and appointment review")}>
    <p>{t("待登记的到期协议", "Expired agreements awaiting queue entry")} · {due}</p>
    <ActionForm command="sweep" language={language} label={t("更新到期与预约队列", "Refresh expiry and appointment queues")} />
    {tasks.length ? <OpsTable headings={[t("商品", "Item"), t("到期时间", "Expires at"), t("到期处理约定", "Agreed disposition"), t("状态", "Status")]} actionLabel={t("操作", "Actions")} closeLabel={t("收起", "Close")} rows={tasks.map(task => ({
      id: task.id, label: t("处理到期", "Resolve expiry"), cells: [t(task.consignment.item.titleZh, task.consignment.item.titleEn ?? task.consignment.item.titleZh), localDate(task.consignment.expiresAt, language),
        task.automaticAmount ? t("自动收购 ", "Automatic buyout ") + money(task.automaticAmount, language) : status(task.resolution || task.consignment.quote.expiryMethod, language),
        task.resolvedAt ? t("已处理", "Resolved") : task.automaticAmount ? t("收购款待支付", "Buyout payment due") : t("待处理", "Open")],
      details: task.resolvedAt ? undefined : task.automaticAmount ? <ActionForm command="automaticBuybackPaid" language={language}
        label={t("登记已支付收购款", "Record buyout payment")} confirm={t("确认已向卖家实际支付收购款？", "Confirm the buyout was paid to the seller?")}>
        {hidden("target", task.id)}
        <p>{money(task.automaticAmount, language)}</p>
        <Input label={t("付款凭号", "Payment reference")} name="reference" required />
      </ActionForm> : <><details>
        <summary>{t("提议续期和新售价", "Propose an extension and new price")}</summary>
        <ActionForm command="renew" language={language} label={t("发送新版协议", "Send revised agreement")}>
          {hidden("target", task.consignment.itemId)}
          <div className="fields">
            <DecimalInput required name="price" label={t("建议售价（元）", "Suggested price (¥)")} value={task.consignment.quote.price} />
            <DecimalInput required name="minimum" label={t("最低授权售价（元）", "Minimum authorized price (¥)")} value={task.consignment.quote.minimum} />
            <Input type="number" min={1} required name="durationDays" label={t("新寄卖天数", "New consignment days")} value={task.consignment.quote.durationDays} />
            <Input name="notes" required label={t("续期与调整说明", "Renewal and adjustment notes")} />
          </div>
        </ActionForm>
        {task.consignment.item.quoteByitem[0]?.id !== task.consignment.quoteId &&
          task.consignment.item.quoteByitem[0]?.quoteDecisionByquote?.decision === "ACCEPTED" &&
          <ActionForm command="activateRenewal" language={language} label={t("确认卖家授权并续期", "Activate seller-authorized extension")}>
            {hidden("target", task.consignment.itemId)}
          </ActionForm>}
      </details>
      {task.consignment.quote.expiryMethod !== "EXTEND" && <ActionForm command="expiry" language={language} label={t("确认已按协议处理", "Confirm agreed action completed")}
        confirm={t("确认已完成协议所列的线下操作？", "Confirm completion of the agreed offline action?")}>
        {hidden("target", task.id)}
        {hidden("action", task.consignment.quote.expiryMethod)}
          {task.consignment.quote.expiryMethod === "BUYBACK" && <>
            <DecimalInput name="amount" label={t("实际支付（元）", "Amount paid (¥)")} value={task.consignment.quote.guarantee} required />
            <Input name="reference" label={t("支付凭号", "Payment reference")} required />
          </>}
      </ActionForm>}
      </>
    }))} /> : <Empty language={language} />}
  </Panel>;
}
async function References({ language }: { language: Locale }) {
  const t = translator(language);
  const { rows, error, skipped } = await loadMarketReferences();
  return <Panel title={t("高校毕业季闲置价格", "Campus graduation-sale prices")}>
    <p>{t("修改项目中的 Excel 并保存后，刷新本页即可读取。报价时会显示匹配条目，由工作人员判断价格。", "Save changes to the project workbook and refresh. Staff see matching observations while preparing a quote.")}</p>
    <Link className="button secondary small" href="/ops/reference-file">{t("下载 Excel", "Download Excel")}</Link>
    {error && <p role="alert" className="error">{t("工作簿无法读取。请检查文件和表头后刷新。", "The workbook could not be read. Check the file and its column headers.")}</p>}
    {skipped > 0 && <p role="status">{t("已跳过无效或重复行", "Invalid or duplicate rows skipped")} {skipped}</p>}
    {rows.length ? <History headings={[t("商品", "Item"), t("品类", "Category"), t("学校", "Campus"), t("年份", "Year"), t("记录口径", "Price basis"), t("金额", "Amount"), t("备注", "Notes")]} rows={rows.map(row => ({ id: row.id, cells: [row.item, row.category, row.school, row.year, row.kind, money(row.fen, language), row.note] }))} /> : !error && <Empty language={language} />}
  </Panel>;
}
async function Configuration({ language }: { language: Locale }) {
  const t = translator(language);
  const [cfg, warehouses, employees] = await Promise.all([settings(), db.warehouse.findMany(),
    db.user.findMany({ where: { role: { in: ["STAFF", "ADMIN"] } }, select: { id: true, name: true, role: true, email: true, disabled: true, demo: true } })]);
  return <>
    <Panel title={t("业务设置", "Operational settings")}>
      <ActionForm command="settings" language={language} label={t("保存设置", "Save settings")}>
        <div className="fields">
          <DecimalInput name="commissionBps" min={0} label={t("默认佣金（%）", "Default commission (%)")} value={cfg.commissionBps} required />
          <Input name="consignmentDays" type="number" label={t("寄卖天数", "Consignment days")} value={cfg.consignmentDays} required />
          <Input name="quoteHours" type="number" label={t("报价有效小时数", "Quote validity (hours)")} value={cfg.quoteHours} required />
          <Input name="holdHours" type="number" label={t("未付款预留小时数", "Unpaid hold (hours)")} value={cfg.holdHours} required />
          <Input name="advanceDays" type="number" label={t("预约最远天数", "Maximum advance booking days")} value={cfg.advanceDays} required />
          <Input name="graceDays" type="number" label={t("错过自提宽限天数", "Missed collection grace days")} value={cfg.graceDays} required />
          <label className="check"><input name="guaranteeEnabled" type="checkbox" defaultChecked={cfg.guaranteeEnabled} />{t("允许新协议约定保底回收", "Allow guarantees on new agreements")}</label>
          <Area name="paymentInstructions" label={t("实际线下付款说明", "Offline payment instructions")} value={cfg.paymentInstructions} />
        </div>
      </ActionForm>
    </Panel>
    <div className="columns">
      <Panel title={t("创建服务时段", "Create service slots")}>
        <ActionForm command="slot" language={language} label={t("创建时段", "Create slot")}>
          <Select name="purpose" label={t("服务类型", "Service")} options={["PICKUP_DROP", "PICKUP_HOME", "COLLECTION", "DELIVERY"].map(value => [value, status(value, language)])} />
          <Input name="point" label={t("服务点或范围", "Service point or area")} required />
          <Input name="startsAt" label={t("开始时间（北京时间）", "Start (China Standard Time)")} type="datetime-local" required />
          <Input name="capacity" label={t("容量", "Capacity")} type="number" min={1} required />
        </ActionForm>
      </Panel>
      <Panel title={t("添加库位", "Add a storage location")}>
        <ActionForm command="location" language={language} label={t("添加库位", "Add location")}>
          <Select name="warehouseId" label={t("仓库", "Warehouse")} options={warehouses.map(w => [w.id, w.name])} />
          <Input name="label" label={t("库位编号", "Location label")} required />
          <Input name="capacity" label={t("容量", "Capacity")} type="number" min={1} required />
        </ActionForm>
      </Panel>
    </div>
    <Panel title={t("员工帐户", "Employee accounts")}>
      <History headings={[t("姓名", "Name"), t("邮箱", "Email"), t("角色", "Role"), t("状态", "Status")]} rows={employees.map(row => ({ id: row.id, cells: [row.name, row.email, status(row.role, language), row.disabled ? t("已停用", "Disabled") : t("启用", "Active")] }))} />
      <ActionForm command="employee" language={language} label={t("创建或更新员工帐户", "Create or update an employee account")}>
        <div className="fields"><Input name="name" label={t("姓名", "Name")} required /><Input name="email" type="email" label={t("邮箱", "Email")} required />
        <Input name="password" type="password" label={t("新密码（至少 10 字符）", "New password (at least 10 characters)")} required />
        <Select name="role" label={t("角色", "Role")} options={["STAFF", "ADMIN"].map(value => [value, status(value, language)])} /></div>
        <label className="check"><input type="checkbox" name="disabled" />{t("停用已有帐户", "Disable existing account")}</label>
      </ActionForm>
    </Panel>
  </>;
}
async function AiUsage({ language }: { language: Locale }) {
  const t = translator(language);
  const [records, flags] = await Promise.all([
    db.aiRecord.findMany({ orderBy: { createdAt: "desc" }, take: 100,
      include: { aiCorrectionByrecord: { select: { id: true, createdAt: true, fields: true } } } }),
    aiFeatureSettings()
  ]);
  const labels = {
    snap: t("识别商品照片", "Analyze item photos"),
    receipt: t("提取购入凭证", "Extract purchase evidence"),
    listing: t("生成双语商品文案", "Generate bilingual listing copy"),
    dorm: t("AI 入住需求分析", "AI dorm needs analysis")
  };
  return <Panel title={t("AI 配置和使用情况", "AI configuration and usage")}>
    <p>{process.env.AI_ENABLED === "true" ? t("已通过环境变量启用", "Enabled through environment configuration") : t("已关闭，核心流程可手动完成", "Disabled. Core workflows are available manually.")}</p>
    <ActionForm command="aiSettings" language={language} label={t("保存功能开关", "Save feature switches")}>
      {(Object.keys(labels) as (keyof typeof labels)[]).map(feature => <label key={feature} className="check">
        <input type="checkbox" name={feature} defaultChecked={flags[feature]} />{labels[feature]}
      </label>)}
    </ActionForm>
    {records.length ? <OpsTable headings={[t("功能", "Feature"), t("模型", "Model"), t("结果", "Outcome"), t("耗时", "Latency"), t("时间", "Time")]} actionLabel={t("操作", "Actions")} closeLabel={t("收起", "Close")} rows={records.map(row => {
      const explanation = feedback[row.status.replace(/^ERROR:/, "")];
      return { id: row.id, label: t("查看记录", "View record"), cells: [labels[row.feature as keyof typeof labels] ?? row.feature, row.model,
        row.status === "OK" ? t("成功", "Success") : explanation ? t(...explanation) : t("失败", "Failed"), row.latencyMs + " ms", localDate(row.createdAt, language)],
        details: row.aiCorrectionByrecord.length ? row.aiCorrectionByrecord.map(correction => <pre key={correction.id}>{JSON.stringify(correction.fields, null, 2)}</pre>) : undefined };
    })} /> : <Empty language={language} />}
  </Panel>;
}
async function Audit({ language }: { language: Locale }) {
  const t = translator(language);
  const records = await db.audit.findMany({ orderBy: { createdAt: "desc" }, include: { actor: { select: { name: true } } }, take: 150 });
  return <Panel title={t("最近审计事件", "Recent audit events")}>{records.length ? <div className="table-wrap"><table>
    <thead><tr><th>{t("时间", "Time")}</th><th>{t("操作代码", "Event code")}</th><th>{t("操作人", "Actor")}</th><th>{t("记录编号", "Record ID")}</th></tr></thead>
    <tbody>{records.map(row => <tr key={row.id}><td>{localDate(row.createdAt, language)}</td><td>{row.action}</td><td>{row.actor?.name ?? t("系统", "System")}</td><td>{row.entityId}</td></tr>)}</tbody>
  </table></div> : <Empty language={language} />}</Panel>;
}
