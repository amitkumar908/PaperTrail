import { requestWorkspace } from "@/lib/workspace";
import { db } from "@/lib/db";
import { businessDate } from "@/lib/config";
import { parseCreate } from "@/lib/validation";
import { payloadDigest, insertOrder, insertValues, creationEvent, confirmCreation } from "@/lib/create-order";
import { jsonBody, respond } from "@/lib/http";
import { orderList } from "@/lib/order-list";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return respond(() =>
    orderList(request, businessDate(), () => db.order.findMany({ where: { workspace: requestWorkspace(request) }, orderBy: { reference: "asc" } })),
  );
}

export function POST(request: Request) {
  return respond(async () => {
    const workspace = requestWorkspace(request);
    const input = parseCreate(await jsonBody(request), businessDate());
    const digest = await payloadDigest(input);
    return db.$transaction(async tx => {
      await tx.$executeRawUnsafe(insertOrder, ...insertValues(input, digest, workspace));
      await tx.$executeRawUnsafe(creationEvent, input.actor, input.requestId);
      const row = await tx.order.findUniqueOrThrow({ where: { createKey: input.requestId } });
      return confirmCreation(row, digest, workspace);
    });
  });
}
