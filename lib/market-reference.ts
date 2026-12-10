import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { readSheet } from "read-excel-file/node";

const sheetName = "毕业季样本";
const headers = ["商品", "品类", "学校", "年份", "记录口径", "价格（元）", "备注"];
const kinds = ["报道叫价", "报道成交", "人工记录"];
export const marketReferencePath = () => resolve(process.env.MARKET_REFERENCE_XLSX || "outputs/exitbox-market-reference/campus-prices.xlsx");
type Reference = { id: string; item: string; category: string; school: string; year: number; kind: string; fen: number; note: string };

export async function loadMarketReferences() {
  let data;
  try {
    const workbook = await readFile(marketReferencePath());
    data = await readSheet(workbook, sheetName);
  } catch {
    return { rows: [] as Reference[], error: true, skipped: 0 };
  }
  const headerIndex = data.findIndex(row => headers.every((name, index) => row[index + 1] === name));
  if (headerIndex === -1) return { rows: [] as Reference[], error: true, skipped: 0 };
  const records = new Map<string, Reference>();
  let skipped = 0;
  for (const row of data.slice(headerIndex + 1)) {
    const cells = row.slice(1, 8);
    if (cells.every(cell => cell === null || cell === "")) continue;
    const [item, category, school, year, kind, price, note] = cells.map(cell => typeof cell === "string" ? cell.trim() : cell);
    const fen = typeof price === "number" ? Math.round(price * 100) : 0;
    if (typeof item !== "string" || !item || typeof category !== "string" || !category || typeof school !== "string" || !school ||
      typeof year !== "number" || !Number.isInteger(year) || year < 1900 || year > 2100 || typeof kind !== "string" || !kinds.includes(kind) ||
      typeof price !== "number" || fen < 1 || fen > 20_000_000 || Math.abs(price * 100 - fen) > 0.000001) {
      skipped++;
      continue;
    }
    const id = JSON.stringify([item, category, school, year, kind, fen]);
    if (records.has(id)) {
      skipped++;
      continue;
    }
    records.set(id, { id, item, category, school, year, kind, fen, note: typeof note === "string" ? note : "" });
  }
  return { rows: Array.from(records.values()).sort((a, b) => b.year - a.year), error: false, skipped };
}

export async function readMarketReferences() {
  return (await loadMarketReferences()).rows;
}
