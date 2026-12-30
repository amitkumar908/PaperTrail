import { db } from "@/lib/db";
import { businessDate } from "@/lib/config";
import { deadlineLabel } from "@/lib/calendar";
import { RequestError } from "@/lib/domain";
import { respond, type ReferenceContext } from "@/lib/http";
import { summarize } from "@/lib/orders";
import { normalizeReference } from "@/lib/validation";

export const dynamic = "force-dynamic";

export function GET(_: Request, context: ReferenceContext) {
  return respond(async () => {
    const reference = normalizeReference((await context.params).reference);
    const date = businessDate();
    // Read the peer set and history in one snapshot, even during another staff edit.
    const [rows, history] = await db.$transaction([
      db.order.findMany({ orderBy: { reference: "asc" } }),
      db.orderEvent.findMany({ where: { orderReference: reference }, orderBy: { id: "asc" } }),
    ]);
    const order = summarize(rows, date).find((row) => row.reference === reference);
    if (!order) throw new RequestError(404, "Order not found.");
    return {
      businessDate: date,
      order: { ...order, timing: deadlineLabel(order.stage, order.due, date) },
      history,
    };
  });
}
