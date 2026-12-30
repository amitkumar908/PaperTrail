import type { WorkspaceName } from "./workspace";
import { db } from "./db";
import { transition, RequestError, type ActionInput } from "./domain";

const conflict = () =>
  new RequestError(409, "This order changed. Refresh its details before trying again.");

export async function applyAction(reference: string, input: ActionInput, today: string, workspace: WorkspaceName) {
  return db.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { reference, workspace } });
    if (!order) throw new RequestError(404, "Order not found.");
    if (order.archivedAt) throw new RequestError(409, "Restore this order before updating it.");
    if (order.version !== input.expectedVersion) throw conflict();
    const change = transition(order, input);
    const updated = await tx.order.updateMany({
      where: { reference, version: input.expectedVersion },
      data: { ...change, stageSince: today, version: { increment: 1 } },
    });
    if (updated.count !== 1) throw conflict();
    const hold = input.action === "resume" ? order : change;
    await tx.orderEvent.create({
      data: {
        orderReference: reference,
        actor: input.actor,
        action: input.action,
        oldStage: order.stage,
        newStage: change.stage,
        heldFrom: hold.heldFrom,
        holdReason: hold.holdReason,
      },
    });
    return { reference, version: order.version + 1 };
  });
}
