import { db } from "@/lib/db";
import { businessDate } from "@/lib/config";
import { respond } from "@/lib/http";
import { orderList } from "@/lib/order-list";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return respond(() =>
    orderList(request, businessDate(), () => db.order.findMany({ orderBy: { reference: "asc" } })),
  );
}
