import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import sharp from "sharp";
import { requireThat } from "./rules";
import { db } from "./db";

export interface ImageStore {
  save(key: string, bytes: Buffer): Promise<void>;
  replace(key: string, bytes: Buffer): Promise<void>;
  load(key: string): Promise<Buffer>;
  remove(key: string): Promise<void>;
}
const root = resolve(process.env.STORAGE_DIR || ".storage");
function assetPath(key: string) {
  requireThat(/^[a-z0-9-]{16,80}$/.test(key), "missing");
  return join(root, key + ".webp");
}
const localImages: ImageStore = {
  async save(key, bytes) {
    await mkdir(root, { recursive: true });
    await writeFile(assetPath(key), bytes, { flag: "wx" });
  },
  async replace(key, bytes) {
    await mkdir(root, { recursive: true });
    const destination = assetPath(key);
    const pending = destination + "." + randomUUID() + ".tmp";
    await writeFile(pending, bytes, { flag: "wx" });
    try {
      await rename(pending, destination);
    } finally {
      await unlink(pending).catch(() => undefined);
    }
  },
  load: key => readFile(assetPath(key)),
  async remove(key) { await unlink(assetPath(key)).catch(() => undefined); }
};
const databaseImages: ImageStore = {
  async save(key, bytes) { await db.imagePayload.create({ data: { id: key, bytes: Uint8Array.from(bytes) } }); },
  async replace(key, bytes) {
    const payload = Uint8Array.from(bytes);
    await db.imagePayload.upsert({ where: { id: key }, create: { id: key, bytes: payload }, update: { bytes: payload } });
  },
  async load(key) {
    const row = await db.imagePayload.findUniqueOrThrow({ where: { id: key }, select: { bytes: true } });
    return Buffer.from(row.bytes);
  },
  async remove(key) { await db.imagePayload.deleteMany({ where: { id: key } }); }
};
export const images = process.env.STORAGE_BACKEND === "postgres" ? databaseImages : localImages;
export async function validatedImage(file: File) {
  requireThat(file.size > 0 && file.size <= 5 * 1024 * 1024, "image");
  const raw = Buffer.from(await file.arrayBuffer());
  const pipeline = sharp(raw, { limitInputPixels: 24000000 });
  try {
    const { format } = await pipeline.metadata();
    requireThat(format && ["jpeg", "png", "webp"].includes(format), "image");
    const bytes = await pipeline.rotate().resize(1800, 1800, { fit: "inside", withoutEnlargement: true }).webp().toBuffer();
    return { bytes, mime: "image/webp", key: randomUUID() };
  } catch {
    requireThat(false, "image");
  }
}
