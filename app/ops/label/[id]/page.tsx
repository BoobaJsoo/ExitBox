import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { userRequired } from "@/lib/auth";
import { locale, translator } from "@/lib/locale";
import { inventoryCode } from "@/lib/rules";
import { PrintButton } from "./print";

export default async function InventoryLabel({ params }: { params: Promise<{ id: string }> }) {
  const [actor, language, { id }] = await Promise.all([userRequired(), locale(), params]);
  if (actor.role === "CUSTOMER") notFound();
  const row = await db.inventory.findUnique({ where: { id }, include: { item: true, location: true } });
  if (!row) notFound();
  const t = translator(language), code = inventoryCode(row.sequence);
  const qr = await QRCode.toDataURL(code, { width: 220, margin: 2, errorCorrectionLevel: "M" });
  return <section className="wrap narrow page"><Link className="nonprint" href="/ops?view=inventory">← {t("仓储管理", "Warehouse")}</Link>
    <div className="print-label"><h1>{code}</h1><img src={qr} alt={"QR " + code} /><p>{t(row.item.titleZh, row.item.titleEn ?? row.item.titleZh)}</p><p>{row.location?.label}</p></div>
    <PrintButton label={t("打印标签", "Print label")} />
  </section>;
}
