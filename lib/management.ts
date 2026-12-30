import { RequestError, type Order } from "./domain";
import { ACTOR_LIMIT, REASON_LIMIT, customerFields, field, objectWithKeys } from "./validation";

export function managementChange(order: Order, value: unknown) {
  const body = objectWithKeys(value, [
    "action",
    "expectedVersion",
    "actor",
    "customerName",
    "email",
    "neededBy",
    "reason",
  ]);
  const { action, expectedVersion } = body;
  const actor = field(body.actor, "staff name", ACTOR_LIMIT);
  if (
    typeof expectedVersion !== "number" ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 0
  )
    throw new RequestError(400, "Expected a nonnegative integer version.");
  if (expectedVersion !== order.version)
    throw new RequestError(409, "Another employee updated this order. Review the latest details.");
  const base = ["action", "actor", "expectedVersion"];
  let data: {
    archivedAt?: string | null;
    customerName?: string;
    email?: string;
    neededBy?: string | null;
  };
  let detail: string;
  switch (action) {
    case "edit": {
      objectWithKeys(value, [...base, "customerName", "email", "neededBy"]);
      if (order.archivedAt || order.stage === "DELIVERED")
        throw new RequestError(409, "Only open active orders can be edited.");
      if (!("neededBy" in body)) throw new RequestError(400, "Include the requested date or null.");
      data = customerFields(body, order.receivedOn);
      const changes = [];
      if (data.customerName !== order.customerName) changes.push("Customer name corrected");
      if (data.email !== order.email) changes.push("Email address corrected");
      if (data.neededBy !== order.neededBy)
        changes.push(
          "Requested date: " + (order.neededBy || "none") + " → " + (data.neededBy || "none"),
        );
      if (!changes.length) throw new RequestError(400, "No changes to save.");
      detail = changes.join(". ");
      break;
    }
    case "archive":
      objectWithKeys(value, [...base, "reason"]);
      if (order.imported || order.archivedAt)
        throw new RequestError(409, "This order cannot be archived.");
      detail = field(body.reason, "archive reason", REASON_LIMIT);
      data = { archivedAt: new Date().toISOString() };
      break;
    case "restore":
      objectWithKeys(value, base);
      if (!order.archivedAt) throw new RequestError(409, "This order is already active.");
      data = { archivedAt: null };
      detail = "Returned to active register";
      break;
    default:
      throw new RequestError(400, "Unknown management action.");
  }
  return { data, detail, actor, action };
}
