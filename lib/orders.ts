import { dueDate, urgency } from "./calendar";
import { type Order, type Urgency } from "./domain";

export function summarize(orders: Order[], today: string) {
  return orders.map((order) => {
    const due = dueDate(order);
    const related = orders.filter(
      (other) =>
        other.reference !== order.reference &&
        other.email === order.email &&
        other.service === order.service &&
        other.receivedOn === order.receivedOn,
    );
    return {
      ...order,
      due,
      urgency: urgency(order.stage, due, today),
      related: related.map((row) => row.reference),
    };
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
    delivered,
  };
}
