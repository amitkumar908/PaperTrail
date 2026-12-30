import { requestWorkspace } from "@/lib/workspace";
import { db } from "@/lib/db";
import { businessDate } from "@/lib/config";
import { customerView } from "@/lib/customer";
import { RequestError } from "@/lib/domain";
import { jsonBody, respond } from "@/lib/http";
import { parseLookup } from "@/lib/validation";

export function POST(request: Request) {
  return respond(async () => {
    const credentials = parseLookup(await jsonBody(request));
    const order = await db.order.findFirst({ where: { ...credentials, workspace: requestWorkspace(request), archivedAt: null } });
    if (!order) throw new RequestError(404, "No order matches those details.");
    return customerView(order, businessDate());
  });
}
