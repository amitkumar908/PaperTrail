import { expect, it } from "vitest";
import { morningQueue } from "../lib/priority";
import { summarize } from "../lib/orders";
import { order } from "./fixture";

const today = "2027-01-11";
it("resolves coincident triggers in hold, requested, service order", () => {
  const held = order({
    stage: "ON_HOLD",
    heldFrom: "RECEIVED",
    stageSince: "2027-01-11",
    neededBy: "2027-01-13",
  });
  const rows = summarize([held], today);
  expect(morningQueue(rows)[0]).toMatchObject({
    triggerDate: "2027-01-13",
    reason: "Follow-up due",
    nextAction: "Confirm the missing hold reason.",
  });
  expect(morningQueue([{ ...rows[0], stage: "RECEIVED" }])[0].reason).toBe("Needed by");
  expect(morningQueue([{ ...rows[0], neededBy: null, stageSince: "2027-01-14" }])[0].reason).toBe(
    "Service due",
  );
});
it("breaks cross-order ties by oldest stage and then reference, independent of input order", () => {
  const rows = ["C", "B", "A"].map((ref) =>
    order({ reference: ref, stageSince: ref === "B" ? "2027-01-07" : "2027-01-08" }),
  );
  expect(morningQueue(summarize(rows, today)).map((row) => row.reference)).toEqual(["B", "A", "C"]);
});
it("ranks 40 open cases, retains urgency and promotes the eleventh when one is delivered", () => {
  const orders = Array.from({ length: 40 }, (_, index) =>
    order({ reference: "T-" + String(index).padStart(2, "0"), email: index + "@example.test" }),
  );
  const rows = summarize(orders, "2027-01-14");
  expect(morningQueue(rows).map((r) => r.reference)).toEqual(
    orders.slice(0, 10).map((r) => r.reference),
  );
  expect(morningQueue(rows)[0].urgency).toBe("Late");
  rows[0].stage = "DELIVERED";
  expect(morningQueue(rows).map((r) => r.reference)).toEqual(
    orders.slice(1, 11).map((r) => r.reference),
  );
  expect(morningQueue([])).toEqual([]);
  expect(morningQueue(rows.slice(0, 2))).toHaveLength(1);
});
