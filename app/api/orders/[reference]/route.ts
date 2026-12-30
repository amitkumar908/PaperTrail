import { requestWorkspace } from "@/lib/workspace";
import { db } from "@/lib/db";
import { businessDate } from "@/lib/config";
import { deadlineLabel } from "@/lib/calendar";
import { RequestError } from "@/lib/domain";
import { respond, type ReferenceContext } from "@/lib/http";
import { duplicateFields, summarizeOrder } from "@/lib/orders";
import { normalizeReference } from "@/lib/validation";

export const dynamic = "force-dynamic";

export function GET(request: Request, context: ReferenceContext) {
  return respond(async () => {
    const reference = normalizeReference((await context.params).reference);
    const date = businessDate();
    // Read the peer set and history in one snapshot, even during another staff edit.
    return db.$transaction(async (tx) => {
      const record = await tx.order.findUnique({ where: { reference, workspace: requestWorkspace(request) } });
      if (!record) throw new RequestError(404, "Order not found.");
      const peers = await tx.order.findMany({
        where: { ...duplicateFields(record), workspace: record.workspace, archivedAt: null, reference: { not: reference } },
        select: { reference: true },
        orderBy: { reference: "asc" },
      });
      const history = await tx.orderEvent.findMany({
        where: { orderReference: reference },
        orderBy: { id: "asc" },
      });
      const order = summarizeOrder(
        record,
        date,
        peers.map((peer) => peer.reference),
      );
      return {
        businessDate: date,
        order: { ...order, timing: deadlineLabel(order.stage, order.due, date) },
        history,
      };
    });
  });
}
