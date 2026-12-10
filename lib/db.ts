import { Prisma, PrismaClient } from "@prisma/client";

const globalDb = globalThis as typeof globalThis & { exitboxDb?: PrismaClient };
export const db = globalDb.exitboxDb ?? new PrismaClient(
  process.env.EXITBOX_SHARED_DATABASE_URL ? { datasourceUrl: process.env.EXITBOX_SHARED_DATABASE_URL } : undefined
);
if (process.env.NODE_ENV !== "production") globalDb.exitboxDb = db;
export type Tx = Prisma.TransactionClient;

export async function serial<T>(run: (tx: Tx) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(run, { isolationLevel: "Serializable", timeout: 10000 });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2034" || attempt >= 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 20 * (attempt + 1)));
    }
  }
}
