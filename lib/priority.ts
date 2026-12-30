import { workingDaysAfter } from "./calendar";
import type { ActiveStage } from "./domain";
import type { StaffOrder } from "./orders";

export const HOLD_FOLLOW_UP_DAYS = 2;
const serviceActions: Record<ActiveStage, string> = {
  RECEIVED: "Review the received documents.",
  DOCS_CHECKED: "Prepare the checked documents for submission.",
  SUBMITTED: "Check the issuing office’s progress.",
  ISSUED: "Confirm the delivery arrangements.",
};

export function morningQueue(rows: StaffOrder[]) {
  const ranked = rows.flatMap((row) => {
    if (row.archivedAt || row.stage === "DELIVERED") return [];
    let triggerDate = row.due;
    let reason = "Service due";
    let nextAction =
      row.stage === "ON_HOLD"
        ? "Review the hold against the service deadline."
        : serviceActions[row.stage];
    // Later checks win equal dates: customer need precedes service, hold precedes both.
    if (row.neededBy && row.neededBy <= triggerDate) {
      triggerDate = row.neededBy;
      reason = "Needed by";
      nextAction = "Check whether the requested date is feasible.";
    }
    const followUp =
      row.stage === "ON_HOLD" ? workingDaysAfter(row.stageSince, HOLD_FOLLOW_UP_DAYS) : null;
    if (followUp && followUp <= triggerDate) {
      triggerDate = followUp;
      reason = "Follow-up due";
      nextAction = row.holdReason
        ? "Follow up on the recorded hold."
        : "Confirm the missing hold reason.";
    }
    if (row.related.length)
      nextAction += " Verify against " + row.related.join(", ") + " before doing duplicate work.";
    return [{ ...row, triggerDate, reason, nextAction, followUp }];
  });
  ranked.sort(
    (a, b) =>
      a.triggerDate.localeCompare(b.triggerDate) ||
      a.stageSince.localeCompare(b.stageSince) ||
      a.reference.localeCompare(b.reference),
  );
  return ranked.slice(0, 10);
}
export type RankedOrder = ReturnType<typeof morningQueue>[number];
