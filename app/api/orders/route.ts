import { db } from "@/lib/db";
import { businessDate } from "@/lib/config";
import { RequestError, stages, urgencies } from "@/lib/domain";
import { respond } from "@/lib/http";
import { summarize, totals } from "@/lib/orders";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return respond(async () => {
    const params = new URL(request.url).searchParams;
    const stage = params.get("stage");
    const urgency = params.get("urgency");
    if ([...params.keys()].some(key => !["stage", "urgency"].includes(key) || params.getAll(key).length > 1) ||
        (stage !== null && !stages.some(value => value === stage)) ||
        (urgency !== null && !urgencies.some(value => value === urgency))) {
      throw new RequestError(400, "Invalid order filters.");
    }
    const date = businessDate();
    const rows = summarize(await db.order.findMany({orderBy: {reference: "asc"}}), date);
    return { businessDate: date, counts: totals(rows),
      orders: rows.filter(row => (!stage || row.stage === stage) && (!urgency || row.urgency === urgency)) };
  });
}
