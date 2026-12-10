import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { Prisma, type Role } from "@prisma/client";
import { z } from "zod";
import { db } from "./db";
import { requireThat, short } from "./rules";

const cookieName = "exitbox_session";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const sessionLife = 7 * 86400000;
export const actorSelect = { id: true, email: true, name: true, role: true, demo: true, locale: true } as const;
export type Actor = Prisma.UserGetPayload<{ select: typeof actorSelect }>;
export async function currentUser(): Promise<Actor | null> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const session = await db.session.findFirst({
    where: { tokenHash: hash(token), expiresAt: { gt: new Date() }, user: {
      disabled: false, ...(process.env.EXITBOX_DEMO === "true" ? {} : { demo: false })
    } },
    select: { user: { select: actorSelect } }
  });
  return session?.user ?? null;
}
export async function userRequired() {
  const actor = await currentUser();
  if (!actor) redirect("/login");
  return actor;
}
export function role(actor: Actor, ...allowed: Role[]) {
  requireThat(allowed.includes(actor.role), "forbidden");
}
export async function throttle(namespace: string, identity: string, limit: number, minutes: number) {
  const now = new Date();
  const key = hash(namespace + ":" + identity);
  const result = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "Throttle" ("id", "key", "count", "expiresAt")
    VALUES (${key}, ${key}, 1, ${new Date(+now + minutes * 60000)})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "Throttle"."expiresAt" <= ${now} THEN 1 ELSE "Throttle"."count" + 1 END,
      "expiresAt" = CASE WHEN "Throttle"."expiresAt" <= ${now} THEN EXCLUDED."expiresAt" ELSE "Throttle"."expiresAt" END
    RETURNING "count"`;
  requireThat(result[0].count <= limit, "rate");
}
const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10).refine(value => Buffer.byteLength(value, "utf8") <= 72)
});
export async function account(data: Record<string, unknown>, register: boolean) {
  const { email, password } = credentials.parse(data);
  const caller = (await headers()).get("x-real-ip") ?? "local";
  await throttle("auth-email", email, 10, 15);
  await throttle("auth-origin", caller, 90, 15);
  let userId: string;
  let home = "/account";
  if (register) {
    const name = short.parse(data.name);
    userId = (await db.user.create({
      data: { name, email, passwordHash: await bcrypt.hash(password, 12), role: "CUSTOMER" }
    })).id;
  } else {
    const user = await db.user.findUnique({ where: { email } });
    const dummyHash = "$2b$12$alxTiO/nfYf7drwwk72L4ORayQBTyuaTucK60WZlB4VwKXW6GEoBG";
    const valid = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
    requireThat(user && valid && !user.disabled && (!user.demo || process.env.EXITBOX_DEMO === "true"), "credentials");
    userId = user.id;
    if (user.role === "ADMIN") home = "/ops";
  }
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + sessionLife);
  await db.session.create({ data: { tokenHash: hash(token), userId, expiresAt } });
  (await cookies()).set(cookieName, token, {
    httpOnly: true, sameSite: "lax", path: "/", expires: expiresAt,
    secure: process.env.NODE_ENV === "production" && process.env.EXITBOX_INSECURE_LOCAL !== "true"
  });
  return home;
}
export async function logout() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: hash(token) } });
  jar.delete(cookieName);
}
