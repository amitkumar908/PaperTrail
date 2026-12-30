import type { PrismaClient } from "@prisma/client";
import { calendarDay } from "./calendar";
import { isActive, serviceDays, stages, type Order } from "./domain";
import { normalizeEmail, normalizeReference } from "./validation";

export async function importOrders(
  db: PrismaClient,
  rows: ReadonlyArray<{
    reference: string;
    customerName: string;
    email: string;
    receivedOn: string;
    stageSince: string;
    neededBy: string | null;
    service: string;
    stage: string;
    heldFrom: string | null;
    holdReason: string | null;
  }>,
) {
  const writes = rows.map((row) => {
    calendarDay(row.receivedOn);
    calendarDay(row.stageSince);
    if (row.neededBy !== null) calendarDay(row.neededBy);
    if (!Object.hasOwn(serviceDays, row.service) || !stages.some((stage) => stage === row.stage)) {
      throw new Error("Invalid imported service or stage.");
    }
    const data = {
      ...row,
      reference: normalizeReference(row.reference),
      email: normalizeEmail(row.email),
    } as Omit<Order, "version">;
    if (
      data.stage === "ON_HOLD"
        ? !isActive(data.heldFrom)
        : data.heldFrom !== null || data.holdReason !== null
    ) {
      throw new Error("Invalid imported hold context.");
    }
    return db.order.upsert({ where: { reference: data.reference }, create: data, update: {} });
  });
  await db.$transaction(writes);
}
