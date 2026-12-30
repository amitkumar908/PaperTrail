import { db } from "../lib/db";
import { importOrders } from "../lib/import-orders";
import orders from "../orders.json";

importOrders(db, orders)
  .then(() => console.log("Order snapshot imported. Existing references preserved."))
  .catch(() => {
    console.error("Order import failed.");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
