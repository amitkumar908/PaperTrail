import { previewDate } from "./calendar";
import { RequestError, stages, urgencies, type Order } from "./domain";
import { summarize, totals } from "./orders";
import { morningQueue } from "./priority";

export async function orderList(
  request: Request,
  date: string,
  readOrders: () => Promise<Order[]>,
) {
  const params = new URL(request.url).searchParams;
  const asOf = previewDate(params.get("asOf"), date);
  const stage = params.get("stage");
  const urgency = params.get("urgency");
  const scope = params.get("scope");
  if (
    [...params.keys()].some(
      (key) =>
        !["stage", "urgency", "scope", "asOf"].includes(key) || params.getAll(key).length > 1,
    ) ||
    (scope !== null &&
      (!["queue", "archived"].includes(scope) ||
        (scope === "queue" && (stage !== null || urgency !== null)))) ||
    (stage !== null && stage !== "OPEN" && !stages.some((value) => value === stage)) ||
    (urgency !== null && !urgencies.some((value) => value === urgency))
  ) {
    throw new RequestError(400, "Invalid order filters.");
  }
  const rows = summarize(
    (await readOrders()).filter((row) => Boolean(row.archivedAt) === (scope === "archived")),
    asOf,
  );
  const summary = { businessDate: date, asOf, counts: totals(rows) };
  if (scope === "queue") return { ...summary, scope, orders: morningQueue(rows) };
  return {
    ...summary,
    scope: scope === "archived" ? "archived" : "all",
    orders: rows.filter(
      (row) =>
        (stage === "OPEN" ? row.stage !== "DELIVERED" : !stage || row.stage === stage) &&
        (!urgency || row.urgency === urgency),
    ),
  };
}
