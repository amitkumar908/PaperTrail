import { requestWorkspace } from "@/lib/workspace";
import { db } from "@/lib/db";
import { RequestError } from "@/lib/domain";
import { jsonBody, respond, type ReferenceContext } from "@/lib/http";
import { managementChange } from "@/lib/management";
import { normalizeReference } from "@/lib/validation";

export function POST(request: Request, context: ReferenceContext) {
  return respond(async () => {
    const reference = normalizeReference((await context.params).reference);
    const body = await jsonBody(request);
    return db.$transaction(async tx => {
      const row = await tx.order.findUnique({ where: { reference, workspace: requestWorkspace(request) } });
      if (!row) throw new RequestError(404, "Order not found.");
      const { data, action, actor, detail } = managementChange(row, body);
      const updated = await tx.order.updateMany({ where: { reference, version: row.version }, data: { ...data, version: { increment: 1 } } });
      if (!updated.count) throw new RequestError(409, "Another employee updated this order.");
      await tx.orderEvent.create({ data: { orderReference: reference, oldStage: row.stage, newStage: row.stage, action, actor, detail } });
      return { reference, version: row.version + 1 };
    });
  });
}
