import { PrismaClient } from "@prisma/client";

const local = globalThis as typeof globalThis & { paperTrailDb?: PrismaClient };
export const db = local.paperTrailDb ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") local.paperTrailDb = db;
