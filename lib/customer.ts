import { dueDate, urgency } from "./calendar";
import { serviceLabel, type Order, type Stage } from "./domain";

const progress: Record<Stage, [string, string]> = {
  RECEIVED: ["Order received", "Your documents are awaiting review."],
  DOCS_CHECKED: ["Documents checked", "The next step is submission for processing."],
  SUBMITTED: ["Submitted for processing", "The next step is for the document to be issued."],
  ISSUED: ["Document issued", "Delivery is the next step."],
  DELIVERED: ["Document delivered", "Processing is complete."],
  ON_HOLD: [
    "Processing is on hold",
    "The team needs to review your case before processing can continue.",
  ],
};

// Construct this object field by field. Internal additions must never broaden a public response.
export function customerView(order: Order, today: string) {
  const estimatedDue = dueDate(order);
  const status = urgency(order.stage, estimatedDue, today);
  const [description, next] = progress[order.stage];
  return {
    reference: order.reference,
    service: serviceLabel[order.service],
    progress: description,
    nextStep: next,
    estimatedDue,
    status,
  };
}
export type TrackingResult = ReturnType<typeof customerView>;

export function customerStage(description: string) {
  return (Object.keys(progress) as Stage[]).find(stage => progress[stage][0] === description);
}
