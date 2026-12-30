import { db } from "@/lib/db";
import { businessDate } from "@/lib/config";
import { RequestError, stages, urgencies } from "@/lib/domain";
import { respond } from "@/lib/http";
import { summarize, totals } from "@/lib/orders";
import { morningQueue } from "@/lib/priority";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return respond(async () => {
    const params = new URL(request.url).searchParams;
    const stage = params.get("stage");
    const urgency = params.get("urgency");
    const scope = params.get("scope");
    if (
      [...params.keys()].some(
        (key) => !["stage", "urgency", "scope"].includes(key) || params.getAll(key).length > 1,
      ) ||
      (scope !== null && (scope !== "queue" || params.size !== 1)) ||
      (stage !== null && stage !== "OPEN" && !stages.some((value) => value === stage)) ||
      (urgency !== null && !urgencies.some((value) => value === urgency))
    ) {
      throw new RequestError(400, "Invalid order filters.");
    }
    const date = businessDate();
    const rows = summarize(await db.order.findMany({ orderBy: { reference: "asc" } }), date);
    const summary = { businessDate: date, counts: totals(rows) };
    if (scope === "queue") return { ...summary, scope, orders: morningQueue(rows) };
    return {
      ...summary,
      scope: "all",
      orders: rows.filter(
        (row) =>
          (stage === "OPEN" ? row.stage !== "DELIVERED" : !stage || row.stage === stage) &&
          (!urgency || row.urgency === urgency),
      ),
    };
  });
}
