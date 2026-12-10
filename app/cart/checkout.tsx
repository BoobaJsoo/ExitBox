"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ActionForm } from "../ui";
import { translator, type Locale } from "@/lib/locale-client";
import { checkoutTimeLabel, collectionPoint, shanghaiDateTime } from "@/lib/policies";
import { money } from "@/lib/rules";

type CartRow = { id: string; title: string; photo: string | null; price: number; demo: boolean; available: boolean };
type Slot = { id: string; purpose: string; startsAt: string };

export function Checkout({ rows, slots, language, submissionKey }: {
  rows: CartRow[]; slots: Slot[]; language: Locale; submissionKey: string;
}) {
  const t = translator(language);
  const [kind, setKind] = useState("COLLECTION");
  const [date, setDate] = useState("");
  const [picked, setPicked] = useState(() => new Set(rows.filter(row => row.available).slice(0, 25).map(row => row.id)));
  const allowed = rows.filter(row => row.available);
  const chosen = allowed.filter(row => picked.has(row.id));
  const matching = slots.filter(slot => slot.purpose === kind);
  const keyFor = (slot: Slot) => shanghaiDateTime(new Date(slot.startsAt)).slice(0, 10);
  const dates = [...new Set(matching.map(keyFor))];
  const choices = matching.filter(slot => keyFor(slot) === date);
  const dateLabel = new Intl.DateTimeFormat(language, { dateStyle: "full", timeZone: "Asia/Shanghai" });
  const formId = useId();
  const allSelected = allowed.length > 0 && allowed.every(row => picked.has(row.id));
  function toggle(id: string) {
    setPicked(current => {
      const next = new Set([...current].filter(value => allowed.some(row => row.id === value)));
      if (next.has(id)) next.delete(id);
      else if (next.size < 25) next.add(id);
      return next;
    });
  }
  return <>
    <section className="panel">
      <h2>{t("购物明细", "Items in your cart")}</h2>
      {allowed.length > 0 && <label className="check"><input type="checkbox" checked={allSelected}
        onChange={() => setPicked(new Set(allSelected ? [] : allowed.slice(0, 25).map(row => row.id)))} />
        {allowed.length <= 25 ? t("全选", "Select all") : t("选择前 25 件", "Select first 25")}</label>}
      {rows.map(row => <div key={row.id} className="record cart-line">
        <input type="checkbox" checked={row.available && picked.has(row.id)} disabled={!row.available || chosen.length >= 25 && !picked.has(row.id)}
          aria-label={t("选择 ", "Select ") + row.title} onChange={() => toggle(row.id)} />
        <Link href={"/market/" + row.id} className="cart-photo" aria-label={row.title}>{row.photo && <img src={row.photo} alt="" />}</Link>
        <div><Link href={"/market/" + row.id}>{row.title}</Link>
          <p className="meta">{money(row.price, language)} {row.demo && t("· 演示", "· Demo")} {!row.available && t("· 暂不可售", "· Unavailable")}</p></div>
        <ActionForm command="cart" language={language} label={t("移除", "Remove")} inline>
          <input type="hidden" name="target" value={row.id} /><input type="hidden" name="include" value="false" />
        </ActionForm>
      </div>)}
    </section>
    {allowed.length > 0 && <section className="panel">
      <h2>{t("确认订单与交付", "Checkout and handover")}</h2>
      <p>{t("已选商品合计", "Selected subtotal")} <strong aria-live="polite">{money(chosen.reduce((sum, row) => sum + row.price, 0), language)}</strong></p>
      <ActionForm command="checkout" language={language} label={t("确认并提交订单", "Confirm and place order")} disabled={!chosen.length || !choices.length}>
        <input type="hidden" name="submissionKey" value={submissionKey} />
        {chosen.map(row => <input key={row.id} type="hidden" name="listingIds" value={row.id} />)}
        <label htmlFor={formId}>{t("交付方式", "Handover method")}<select id={formId} name="kind" value={kind} onChange={event => {
          setKind(event.target.value);
          setDate("");
        }}>
          <option value="COLLECTION">{t("到点自提", "Self-collection")}</option>
          <option value="DELIVERY">{t("校园配送", "Campus delivery")}</option>
        </select></label>
        {kind === "COLLECTION" ? <label>{t("自提服务点", "Collection point")}<select aria-label={t("自提服务点", "Collection point")} defaultValue="pku">
          <option value="pku">{t(...collectionPoint)}</option></select></label> :
          <label>{t("校园配送地址", "Campus delivery address")}<input name="address" required maxLength={160} /></label>}
        <label>{t("预约日期", "Appointment date")}<select aria-label={t("预约日期", "Appointment date")} name="bookingDate" required value={date} onChange={event => setDate(event.target.value)}>
          <option value="" disabled>{dates.length ? t("请选择日期", "Choose a date") : t("暂无可选日期", "No available dates")}</option>
          {dates.map(day => <option key={day} value={day}>{dateLabel.format(new Date(day + "T00:00:00+08:00"))}</option>)}
        </select></label>
        <label>{t("预约时段", "Time slot")}<select key={kind + date} aria-label={t("预约时段", "Time slot")} name="slotId" required defaultValue="" disabled={!date}>
          <option value="" disabled>{choices.length ? t("请选择时段", "Choose a time") : t("暂无可选时段", "No available times")}</option>
          {choices.map(slot => <option value={slot.id} key={slot.id}>{checkoutTimeLabel(new Date(slot.startsAt))}</option>)}
        </select></label>
        {kind === "DELIVERY" && <p className="meta">{t("配送费经你确认后才会计入订单。", "Confirm the delivery quote before the fee is added.")}</p>}
      </ActionForm>
    </section>}
  </>;
}
