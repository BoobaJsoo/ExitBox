import Link from "next/link";
import { Custody, type Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { settings } from "@/lib/selling";
import { days, inventoryCode, localDate, money } from "@/lib/rules";
import { status, translator, type Locale } from "@/lib/locale";
import { DecimalInput, Area, Empty, hidden, Input, Panel, Select, Tag } from "@/components/common";
import { ActionForm } from "../ui";
import { OpsTable } from "./table";
import { readMarketReferences } from "@/lib/market-reference";

export async function Intake({ language, admin, clearance = false }: { language: Locale; admin: boolean; clearance?: boolean }) {
  const t = translator(language);
  const [items, locations, cfg, references] = await Promise.all([
    db.item.findMany({ where: { service: clearance ? "BUYBACK" : "CONSIGN", withdrawnAt: null },
      orderBy: [{ request: { createdAt: "desc" } }, { id: "desc" }], take: 100, include: {
      request: { include: { seller: { select: { name: true, email: true } } } },
      inventoryByitem: true, acquisitionByitem: true, assetByitem: true, consignmentByitem: true, category: true,
      inspectionByitem: { orderBy: { createdAt: "desc" }, take: 4 },
      quoteByitem: { orderBy: { version: "desc" }, include: { quoteDecisionByquote: true } }
    } }),
    db.location.findMany({ include: { warehouse: true } }), settings(), readMarketReferences()
  ]);
  const conditions = ["GOOD", "LIKE_NEW", "FAIR"].map(value => [value, status(value, language)] as [string, string]);
  return <Panel title={clearance ? t("清仓报价与验收", "Clearance offers and intake") : t("商品审核队列", "Item review queue")}>
    <p className="meta">{clearance ? t("按整批报价，结合成色、有效期和搬运成本估价。卖家同意后预约上门，按数量和实物验收。", "Quote each lot after considering condition, expiry and handling costs. Book pickup after acceptance, then count and verify the items.") :
      t("先审核资料并发初步报价。卖家接受后预约交接。实物质检通过、卖家确认最终条款后，才能正式入库。", "Review the submitted details and issue a preliminary quote. The seller accepts and books handover. Admission requires a passed physical inspection and seller acceptance of the final terms.")}</p>
    {!items.length && <Empty language={language} />}
    {items.length > 0 && <OpsTable headings={[t("商品", "Item"), t("提交人", "Seller"), t("申请状态", "Review"), t("卖家期望价", "Asking price"), t("最新报价", "Latest quote"), t("质检", "Inspection"), t("入库状态", "Custody")]} actionLabel={t("操作", "Actions")} closeLabel={t("收起", "Close")} rows={items.map(item => {
      const quote = item.quoteByitem[0];
      const inspection = item.inspectionByitem[0];
      const stock = item.inventoryByitem;
      const preliminary = !stock;
      const isLot = item.quantity !== null;
      const expired = !!item.bestBefore && item.bestBefore <= new Date();
      const automaticPolicy = !!item.request.termsAcceptedAt;
      const reviewLabel = item.review === "REVIEWING" && quote ? t("初审已通过", "Initial review passed") : status(item.review, language);
      const comparable = references.filter(row => row.item === item.typeName || item.titleZh.includes(row.item)).slice(0, 4);
      return { id: item.id, label: t("查看与处理", "Review item"), cells: [
        <><strong>{t(item.titleZh, item.titleEn ?? item.titleZh)}</strong>{item.request.demo && <span className="demo">{t("演示", "Demo")}</span>}<p className="meta">{status(item.service, language)}</p></>,
        item.request.seller.name, <span className="tag">{reviewLabel}</span>, item.expectedPrice === null ? "—" : money(item.expectedPrice, language),
        quote ? <>{money(quote.price, language)}<p className="meta">{status(quote.stage, language)} V{quote.version}</p>
          <p className="meta">{quote.quoteDecisionByquote ? status(quote.quoteDecisionByquote.decision, language) : t("待卖家确认", "Awaiting seller")}</p></> : "—",
        inspection ? <Tag value={inspection.result} language={language} /> : "—", stock ? <Tag value={stock.custody} language={language} /> : "—"
      ], details: <>
        <p className="meta">{item.request.seller.name} · {item.request.seller.email} · {item.id}</p>
        <p>{t(item.category.zh, item.category.en)} · {t(item.typeName, item.typeNameEn ?? item.typeName)}</p>
        <p><strong>{t("卖家初始期望价", "Seller’s initial asking price")}</strong> {item.expectedPrice === null ? t("未填写", "Not provided") : money(item.expectedPrice, language)}</p>
        {isLot && <p>{t("整批数量", "Lot quantity")} <strong>{item.quantity}</strong>　{t("有效期限", "Best before")} {item.bestBefore ? localDate(new Date(+item.bestBefore - 1), language) : "—"}
          {expired ? t("（已过期）", " (expired)") : ""}</p>}
        <p>{item.brand} {item.model} {item.specifications} · {status(item.condition, language)} · {item.defects}</p><p>{t(item.descriptionZh, item.descriptionEn || item.descriptionZh)}</p>
        {item.reviewNote && <p>{item.reviewNote}</p>}
        <div className="actions">{item.assetByitem.map(a => <a key={a.id} href={"/media/" + a.id}>{status(a.kind, language)}</a>)}</div>
        {item.quoteByitem.length > 0 && <History title={t("报价记录", "Quote history")} headings={[t("版本", "Version"), t("金额", "Amount"), t("有效期", "Valid until"), t("卖家决定", "Seller decision"), t("说明", "Note")]} rows={item.quoteByitem.map(row => ({ id: row.id, cells: [status(row.stage, language) + " V" + row.version, money(row.price, language), localDate(row.validUntil, language), row.quoteDecisionByquote ? status(row.quoteDecisionByquote.decision, language) : t("待决定", "Awaiting decision"), row.adjustment || row.notes] }))} />}
        {item.inspectionByitem.length > 0 && <History title={t("质检记录", "Inspection history")} headings={[t("结果", "Result"), t("实物", "Item"), t("功能测试", "Function test"), t("瑕疵", "Defects"), t("时间", "Time")]} rows={item.inspectionByitem.map(row => ({ id: row.id, cells: [status(row.result, language), row.identity, row.functionTests, row.defects, localDate(row.createdAt, language)] }))} />}
        {comparable.length > 0 && <History title={t("毕业季历史参考样本", "Historical graduation-sale references")} headings={[t("商品", "Item"), t("学校", "Campus"), t("金额", "Amount"), t("记录口径", "Price basis"), t("年份", "Year")]} rows={comparable.map(row => ({ id: row.id, cells: [row.item, row.school, money(row.fen, language), row.kind, row.year] }))} />}
        {preliminary && quote?.quoteDecisionByquote?.decision !== "ACCEPTED" && <ActionForm command="review" label={t("保存审核结果", "Save review outcome")} language={language}>
          {hidden("target", item.id)}<div className="fields"><Select name="review" label={t("审核决定", "Review decision")} options={["REVIEWING", "NEEDS_INFO", "REJECTED"].map(value => [value, status(value, language)])} />
          <Input name="note" label={t("审核说明", "Review note")} required /></div>
        </ActionForm>}
        {isLot && stock?.custody === "TEMPORARY" && !item.acquisitionByitem && <ActionForm command="inspect" label={t("保存清点验收", "Save pickup verification")} language={language}>
          {hidden("target", item.id)}
          <Input type="number" name="counted" min={0} max={99} label={t("实际清点数量", "Count received")} required />
          <Select name="result" label={t("物品是否与申请一致", "Does the lot match?")} options={[["FAIL", t("不一致", "Mismatch")], ["PASS", t("清点无误", "Matches")]]} />
          <Input name="defects" label={t("差异记录", "Differences")} />
        </ActionForm>}
        {!isLot && stock?.custody === "TEMPORARY" && quote?.stage === "PRELIMINARY" && <ActionForm command="inspect" label={t("保存实体质检", "Record physical inspection")} language={language}>
          {hidden("target", item.id)}
          <div className="fields">
            <Input name="identity" label={t("实际商品识别", "Verified item identity")} required />
            <Input name="brand" label={t("核实品牌", "Verified brand")} /><Input name="model" label={t("核实型号", "Verified model")} />
            <Select name="condition" label={t("实际成色", "Actual condition")} options={conditions} />
            <Input name="defects" label={t("可见瑕疵", "Visible defects")} />
            <Input name="functionTests" label={t("功能测试结果", "Functional test results")} required />
            <Select name="result" label={t("质检结果", "Inspection result")} options={["FAIL", "PASS"].map(value => [value, status(value, language)])} />
            <label>{t("质检照片（最多 4 张）", "Inspection photos (up to 4)")}<input type="file" multiple name="photos" accept="image/png,image/jpeg,image/webp" /></label>
          </div>
        </ActionForm>}
        {item.review !== "REJECTED" && !expired && !item.consignmentByitem && !item.acquisitionByitem &&
          (preliminary || !isLot && stock?.custody === "TEMPORARY" && inspection?.result === "PASS") &&
          <ActionForm command="quote" label={isLot ? t("发送整批清仓报价", "Send clearance offer") : preliminary ? quote ? t("发布新版初步报价", "Revise preliminary quote") : t("通过初审并发送报价", "Approve review and send preliminary quote") : t("发布新版最终报价", "Issue final quote")} language={language}>
            {hidden("target", item.id)}{hidden("stage", preliminary ? "PRELIMINARY" : "FINAL")}
            <div className="fields">
              <DecimalInput name="price" label={t("人工报价（元）", "Manual price (¥)")} value={quote?.price} required />
              <Input name="adjustment" label={t("报价调整原因", "Reason for price adjustment")} />
              {item.service === "CONSIGN" && <>
                <DecimalInput name="commissionBps" label={t("佣金（%）", "Commission (%)")} value={quote?.commissionBps ?? cfg.commissionBps} min={0} />
                {!automaticPolicy && <Input name="durationDays" label={t("寄卖天数", "Consignment days")} value={quote?.durationDays ?? cfg.consignmentDays} type="number" min={1} />}
                <DecimalInput name="minimum" label={t("最低授权售价（元）", "Minimum authorized price (¥)")} value={quote?.minimum} />
                <DecimalInput name="fee" label={t("约定费用（元）", "Agreed fees (¥)")} value={quote?.fee ?? 0} min={0} />
                {!automaticPolicy && <>{cfg.guaranteeEnabled && <DecimalInput name="guarantee" label={t("保底回收金额（元）", "Guaranteed buyback (¥)")} value={quote?.guarantee} />}
                  <Select name="expiryMethod" label={t("到期处理约定", "Agreed expiry handling")} value={quote?.expiryMethod}
                    options={["RETURN", "EXTEND", "DONATE", ...(cfg.guaranteeEnabled ? ["BUYBACK"] : [])].map(value => [value, value === "BUYBACK" ? t("保底回收", "Guaranteed buyback") : status(value, language)])} /></>}
              </>}
              {item.service === "CONSIGN" && <p className="meta">{automaticPolicy ? t("卖家已接受首次上架满 180 天未售出时按最终报价 40% 自动收购。", "The seller accepted automatic buyout at 40% of the final quote after 180 days from publication.") :
                t("此申请使用原有的寄卖到期约定。", "This application follows its existing expiry agreement.")}</p>}
              <Area name="notes" label={t("报价说明", "Quote notes")} /></div>
          </ActionForm>}
        {stock?.custody === "TEMPORARY" && quote?.stage === (isLot ? "PRELIMINARY" : "FINAL") && quote.quoteDecisionByquote?.decision === "ACCEPTED" && inspection?.result === "PASS" && <>
          {item.service === "BUYBACK" && admin && !item.acquisitionByitem &&
            <ActionForm command="acquisition" label={t("确认回收款已支付", "Confirm buyback payment sent")} language={language}
              confirm={t("确认线下回收款已实际支付？", "Confirm the offline buyback payment was sent?")}>
              {hidden("target", item.id)}<div className="fields">
              <DecimalInput name="amount" label={t("实付金额（元）", "Amount paid (¥)")} value={quote.price} required />
              <Input name="reference" label={t("付款凭号", "Payment reference")} required /></div>
            </ActionForm>}
          {(item.service === "CONSIGN" || item.acquisitionByitem) && <ActionForm command="admit" label={t("确认正式入库", "Admit to inventory")} language={language}>
            {hidden("target", item.id)}<Select name="locationId" label={t("指派库位", "Storage location")} options={locations.map(row => [row.id, row.warehouse.name + " · " + row.label])} />
          </ActionForm>}
        </>}
      </> };
    })} />}
  </Panel>;
}
export async function PickupQueue({ language }: { language: Locale }) {
  const t = translator(language);
  const [bookings, staff] = await Promise.all([
    db.pickup.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { slot: true, staff: { select: { name: true } }, pickupItemBypickup: { include: { item: true } } } }),
    db.user.findMany({ where: { role: { in: ["STAFF", "ADMIN"] }, disabled: false }, select: { id: true, name: true } })
  ]);
  return <Panel title={t("取件与自送预约", "Pickup and drop-off bookings")}>
    {bookings.length === 0 && <Empty language={language} />}
    {bookings.length > 0 && <OpsTable headings={[t("时间", "Time"), t("方式", "Method"), t("状态", "Status"), t("交接点", "Pickup point"), t("联系人", "Contact"), t("工作人员", "Staff")]} actionLabel={t("操作", "Actions")} closeLabel={t("收起", "Close")} rows={bookings.map(row => ({
      id: row.id, label: t("查看预约", "View booking"), cells: [localDate(row.slot.startsAt, language), status(row.slot.purpose, language), <Tag value={row.status} language={language} />, row.slot.point, row.contact, row.staff?.name],
      details: <>
      <dl><div><dt>{t("取件地址", "Address")}</dt><dd>{row.address || "—"}</dd></div><div><dt>{t("备注", "Notes")}</dt><dd>{row.notes || "—"}</dd></div></dl>
      {row.status === "BOOKED" && <>
        <ActionForm command="pickup" label={t("指派员工", "Assign staff")} language={language}>{hidden("target", row.id)}{hidden("outcome", "ASSIGN")}
        <Select name="staffId" label={t("员工", "Staff member")} value={row.staffId ?? undefined} options={staff.map(person => [person.id, person.name])} /></ActionForm>
        <ActionForm command="pickup" label={t("记录交接", "Record handover")} language={language}>
          {hidden("target", row.id)}
          <Select name="outcome" label={t("交接结果", "Handover outcome")} options={["COMPLETED", "FAILED", "CANCELLED"].map(value => [value, status(value, language)])} />
          <fieldset><legend>{t("勾选实际收到的商品", "Select the items actually received")}</legend>
          {row.pickupItemBypickup.map(line => <label className="check" key={line.id}><input name="itemIds" type="checkbox" value={line.itemId} />{t(line.item.titleZh, line.item.titleEn ?? line.item.titleZh)}</label>)}</fieldset>
        </ActionForm>
      </>}
    </> }))} />}
  </Panel>;
}
export async function Inventory({ language, query, custody, listingMode = false }: { language: Locale; query?: string; custody?: string; listingMode?: boolean }) {
  const t = translator(language);
  const q = typeof query === "string" ? query.trim().slice(0, 160) : "";
  const filter = Object.values(Custody).find(value => value === custody);
  const sequence = /^EB-\d{1,9}$/i.test(q) ? Number(q.slice(3)) : undefined;
  const where: Prisma.InventoryWhereInput = { custody: filter,
    ...(listingMode ? { AND: [{ OR: [{ custody: "STORED" }, { listingByinventory: { isNot: null } }] }] } : {}),
    ...(sequence !== undefined ? { sequence } : q ? { OR: [
      { item: { titleZh: { contains: q, mode: "insensitive" } } }, { item: { titleEn: { contains: q, mode: "insensitive" } } },
      { location: { label: { contains: q, mode: "insensitive" } } }
    ] } : {})
  };
  const [locations, inventory] = await Promise.all([
    db.location.findMany({ include: { warehouse: true, _count: { select: { inventoryBylocation: true } } } }),
    db.inventory.findMany({ where, orderBy: { sequence: "desc" }, take: 100, include: { item: { include: {
      quoteByitem: { orderBy: { version: "desc" }, take: 1 }, consignmentByitem: true, inspectionByitem: { orderBy: { createdAt: "desc" }, take: 1 }
    } }, listingByinventory: true, holdByinventory: true, location: true,
      movementByinventory: { orderBy: { createdAt: "desc" }, include: { from: true, to: true, staff: { select: { name: true } } } } } })
  ]);
  return <>
    {!listingMode && <Panel title={t("库位与容量", "Locations and capacity")}>{locations.length ? <History headings={[t("仓库", "Warehouse"), t("库位", "Location"), t("已用", "In use"), t("容量", "Capacity")]} rows={locations.map(row => ({ id: row.id, cells: [row.warehouse.name, row.label, row._count.inventoryBylocation, row.capacity] }))} /> : <Empty language={language} />}</Panel>}
    <Panel title={listingMode ? t("货架内容与发布", "Storefront content and publication") : t("库存与出入库", "Inventory and movements")}>
      <form className="actions" method="get">
        {hidden("view", listingMode ? "listings" : "inventory")}<Input name="q" type="search" value={q} label={t("库存编号、商品或库位", "Inventory code, item or location")} />
        <Select name="custody" label={t("实物状态", "Custody status")} optional value={filter ?? ""} options={Object.values(Custody).map(value => [value, status(value, language)])} />
        <button type="submit" className="button small">{t("筛选", "Filter")}</button>
      </form>
      {!inventory.length && <Empty language={language} />}
      {inventory.length > 0 && <OpsTable headings={[t("编号", "Code"), t("商品", "Item"), t("实物状态", "Custody"), t("库位", "Location"), ...(listingMode ? [t("发布状态", "Publication"), t("售价", "Price")] : [t("库存状况", "Stock condition"), t("在库天数", "Days held")])]} actionLabel={t("操作", "Actions")} closeLabel={t("收起", "Close")} rows={inventory.map(row => {
        const listing = row.listingByinventory, item = row.item;
        const eligible = row.custody === "STORED" && row.health === "OK" && !row.holdByinventory &&
          (row.owner === "EXITBOX" || item.consignmentByitem?.state === "ACTIVE" && item.consignmentByitem.expiresAt > new Date());
        return { id: row.id, label: listingMode ? (eligible ? t("编辑商品", "Edit listing") : t("查看商品", "View listing")) : t("管理库存", "Manage stock"), cells: [
          inventoryCode(row.sequence), listing ? t(listing.titleZh, listing.titleEn) : t(item.titleZh, item.titleEn ?? item.titleZh), <Tag value={row.custody} language={language} />, row.location?.label,
          ...(listingMode ? [listing ? status(listing.state, language) : t("待建商品", "Not listed"), listing ? money(listing.price, language) : "—"] :
            [row.holdByinventory ? t("已预留", "Reserved") : status(row.health, language), Math.max(0, Math.floor((Date.now() - +row.arrivedAt) / days(1)))])
        ], details: <>
          {listingMode ? <>
            {!eligible && <p>{t("编辑发布需要已正式入库、状态正常、未被预留且拥有有效出售授权的商品。", "Publication requires admitted, intact, unreserved stock with current authorization.")}</p>}
            {listing?.state === "PUBLISHED" && <p><Link href={"/market/" + listing.id}>{t("查看前台商品", "View on marketplace")}</Link></p>}
          </> : <>
          <p><Link href={"/ops/label/" + row.id}>{t("查看可打印二维码标签", "View printable QR label")}</Link></p>
          {row.movementByinventory.length > 0 && <History title={t("库存流转记录", "Movement history")} headings={[t("变更", "Change"), t("原库位", "From"), t("目标库位", "To"), t("经办人", "Staff"), t("时间", "Time"), t("备注", "Notes")]} rows={row.movementByinventory.map(m => ({ id: m.id, cells: [movementName(m.kind, t), m.from?.label, m.to?.label, m.staff.name, localDate(m.createdAt, language), m.note] }))} />}
          {["STORED", "TEMPORARY"].includes(row.custody) && <ActionForm command="move" label={t("记录库存变更", "Record stock change")} language={language}>
            {hidden("target", row.id)}<div className="fields">
              <Select name="kind" label={t("操作", "Operation")} options={[...(row.custody === "STORED" ? ["TRANSFER"] : ["RETURN_TEMPORARY"]), "DAMAGED", "MISSING"].map(kind => [kind, movementName(kind, t)])} />
              <Select optional name="locationId" label={t("目标库位（移库）", "New location (transfer)")} options={locations.map(loc => [loc.id, loc.warehouse.name + " · " + loc.label])} />
              <Input name="note" label={t("变更原因", "Reason")} required />
            </div>
          </ActionForm>}
          </>}
          {listingMode && eligible && <>
            <details><summary>{t("AI 双语文案建议", "AI bilingual listing suggestion")}</summary>
              <ActionForm command="bilingual" language={language} label={t("生成建议", "Generate suggestion")}>{hidden("target", item.id)}</ActionForm>
            </details>
            <ActionForm command="listing" label={t("确认内容并保存上架状态", "Confirm content and save listing status")} language={language}>
              {hidden("target", item.id)}<div className="fields">
              <Input name="titleZh" label={t("中文名称", "Chinese title")} value={listing?.titleZh ?? item.titleZh} required />
              <Input name="titleEn" label={t("英文名称", "English title")} value={listing?.titleEn ?? item.titleEn} required />
              <Area name="descriptionZh" label={t("中文描述", "Chinese description")} value={listing?.descriptionZh ?? item.descriptionZh} required />
              <Area name="descriptionEn" label={t("英文描述", "English description")} value={listing?.descriptionEn ?? item.descriptionEn} required />
              <DecimalInput name="price" label={t("售价（元）", "Price (¥)")} value={listing?.price ?? item.quoteByitem[0]?.price} required />
              <Select name="state" label={t("发布状态", "Publication status")} value={listing?.state}
                options={["DRAFT", "PUBLISHED", "WITHDRAWN"].map(value => [value, status(value, language)])} /></div>
              <p className="meta">{t("已锁定的质检瑕疵", "Verified defects")} · {item.inspectionByitem[0]?.defects || "—"}</p>
            </ActionForm>
          </>}
        </> };
      })} />}
    </Panel>
  </>;
}
export function History({ title, headings, rows }: { title?: string; headings: string[]; rows: { id: string; cells: (string | number | null | undefined)[] }[] }) {
  return <section className="table-wrap">{title && <h3>{title}</h3>}<table><thead><tr>{headings.map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={row.id}>{row.cells.map((cell, index) => <td key={index}>{cell || cell === 0 ? cell : "—"}</td>)}</tr>)}</tbody></table></section>;
}
function movementName(kind: string, t: ReturnType<typeof translator>) {
  const labels: Record<string, string> = {
    HANDOVER: t("收到实物", "Handover received"), ADMISSION: t("入库", "Admitted"),
    FULFILLMENT: t("交付出库", "Fulfillment stock-out"), TRANSFER: t("移库", "Transfer"),
    RETURN: t("退回", "Return"), RETURN_TEMPORARY: t("退回暂存商品", "Return temporary stock"),
    DONATE: t("捐赠出库", "Donation stock-out"), DAMAGED: t("报损", "Damage"), MISSING: t("报失", "Missing")
  };
  return labels[kind] ?? kind;
}
