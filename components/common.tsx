import type { ReactNode } from "react";
import Link from "next/link";
import type { Prisma, Slot } from "@prisma/client";
import { publicInclude } from "@/lib/buying";
import { type Locale, translator, status } from "@/lib/locale";
import { localDate, money } from "@/lib/rules";
import { collectionPoint } from "@/lib/policies";

export type PublicListing = Prisma.ListingGetPayload<{ include: typeof publicInclude }>;
export const hidden = (name: string, value: string | number) => <input type="hidden" name={name} value={value} />;
export function Input({ label, name, type = "text", required = false, value, min, max }: {
  label: string; name: string; type?: string; required?: boolean; value?: string | number | null; min?: number; max?: number;
}) {
  return <label>{label}<input name={name} type={type} required={required} defaultValue={value ?? undefined} min={min} max={max}
    accept={type === "file" ? "image/jpeg,image/png,image/webp" : undefined} /></label>;
}
export function Area({ label, name, value, required }: { label: string; name: string; value?: string | null; required?: boolean }) {
  return <label>{label}<textarea name={name} defaultValue={value ?? undefined} maxLength={3000} required={required} /></label>;
}
export function DecimalInput({ label, name, value, required, min = 0.01 }: {
  label: string; name: string; value?: number | null; required?: boolean; min?: number;
}) {
  return <label>{label}<input name={name} type="number" step=".01" min={min} inputMode="decimal"
    defaultValue={value == null ? undefined : (value / 100).toFixed(2)} required={required} /></label>;
}
export function Select({ label, name, options, value, optional = false }: {
  label: string; name: string; options: [string, string][]; value?: string; optional?: boolean;
}) {
  return <label>{label}<select aria-label={label} name={name} defaultValue={value} required={!optional}>{optional && <option value="">—</option>}
    {options.map(([key, name]) => <option value={key} key={key}>{name}</option>)}
  </select></label>;
}
export function Slots({ label, slots, language, optional }: { label: string; slots: Slot[]; language: Locale; optional?: boolean }) {
  const t = translator(language);
  return <Select name="slotId" label={label} optional={optional} options={slots.map(slot =>
    [slot.id, status(slot.purpose, language) + " · " + localDate(slot.startsAt, language) + " · " + (slot.purpose === "COLLECTION" ? t(...collectionPoint) : slot.point)])} />;
}
export function Panel({ title, children, id }: { title: ReactNode; children?: ReactNode; id?: string }) {
  return <section className="panel" id={id}><h2>{title}</h2>{children}</section>;
}
export function Empty({ language, children }: { language: Locale; children?: ReactNode }) {
  return <p className="empty">{children ?? translator(language)("暂无记录。", "No records yet.")}</p>;
}
export function Tag({ value, language }: { value: string; language: Locale }) {
  return <span className="tag">{status(value, language)}</span>;
}
export function ItemCard({ listing, language, eager = false }: { listing: PublicListing; language: Locale; eager?: boolean }) {
  const t = translator(language);
  const item = listing.inventory.item;
  const title = t(listing.titleZh, listing.titleEn);
  return <article className="product">
    <Link href={"/market/" + listing.id} className="product-media" aria-label={title}>
      {item.assetByitem[0] ? <img src={"/media/" + item.assetByitem[0].id} alt={title} loading={eager ? "eager" : "lazy"} /> : <span>{t("暂无照片", "Photo unavailable")}</span>}
    </Link>
    <div className="product-body">
      <p className="meta">{t(item.category.zh, item.category.en)} · {status(listing.condition, language)}
        {listing.demo && <span className="demo">{t("演示", "Demo")}</span>}</p>
      <h3><Link href={"/market/" + listing.id}>{title}</Link></h3>
      <strong>{money(listing.price, language)}</strong>
    </div>
  </article>;
}
