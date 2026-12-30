import { dueDate, urgency } from "./calendar";
import { type Order, type Urgency } from "./domain";

export function duplicateFields({ email, service, receivedOn }: Order) {
  return { email, service, receivedOn };
}

export function summarizeOrder(order: Order, today: string, related: string[]) {
  const due = dueDate(order);
  // Explicit staff projection keeps retry credentials out of all read responses.
  const {
    reference,
    customerName,
    email,
    service,
    receivedOn,
    stage,
    stageSince,
    neededBy,
    heldFrom,
    holdReason,
    version,
  } = order;
  return {
    reference,
    customerName,
    email,
    service,
    receivedOn,
    stage,
    stageSince,
    neededBy,
    heldFrom,
    holdReason,
    version,
    archivedAt: order.archivedAt ?? null,
    imported: Boolean(order.imported),
    due,
    urgency: urgency(order.stage, due, today),
    related,
  };
}

export function summarize(orders: Order[], today: string) {
  const groups = Map.groupBy(orders, (order) => JSON.stringify(duplicateFields(order)));
  return orders.map((order) => {
    const group = groups.get(JSON.stringify(duplicateFields(order))) ?? [];
    const related = group
      .filter((peer) => peer.reference !== order.reference)
      .map((peer) => peer.reference);
    return summarizeOrder(order, today, related);
  });
}
export type StaffOrder = ReturnType<typeof summarize>[number];
export function totals(rows: StaffOrder[]) {
  const count = (value: Urgency) => rows.filter((row) => row.urgency === value).length;
  const delivered = count("Delivered");
  return {
    total: rows.length,
    open: rows.length - delivered,
    late: count("Late"),
    atRisk: count("At risk"),
    onTrack: count("On track"),
    onHold: rows.filter((row) => row.stage === "ON_HOLD").length,
    delivered,
  };
}
