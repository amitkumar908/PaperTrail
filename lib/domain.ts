export const activeStages = ["RECEIVED", "DOCS_CHECKED", "SUBMITTED", "ISSUED"] as const;
export const stages = [...activeStages, "DELIVERED", "ON_HOLD"] as const;
export type Stage = (typeof stages)[number];
export type ActiveStage = (typeof activeStages)[number];

export const nextStage: Record<ActiveStage, Stage> = {
  RECEIVED: "DOCS_CHECKED",
  DOCS_CHECKED: "SUBMITTED",
  SUBMITTED: "ISSUED",
  ISSUED: "DELIVERED",
};
export const stageLabel: Record<Stage, string> = {
  RECEIVED: "Received",
  DOCS_CHECKED: "Documents checked",
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  DELIVERED: "Delivered",
  ON_HOLD: "On hold",
};
export const serviceDays = { POLICE_CERT: 10, APOSTILLE: 7, FINGERPRINT: 3 } as const;
export type Service = keyof typeof serviceDays;
export const serviceLabel: Record<Service, string> = {
  POLICE_CERT: "Police certificate",
  APOSTILLE: "Apostille",
  FINGERPRINT: "Fingerprint",
};
export const urgencies = ["Late", "At risk", "On track", "Delivered"] as const;
export type Urgency = (typeof urgencies)[number];

export interface Order {
  reference: string;
  customerName: string;
  email: string;
  service: Service;
  receivedOn: string;
  stage: Stage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: Stage | null;
  holdReason: string | null;
  archivedAt?: string | null;
  imported?: boolean;
  version: number;
}
export interface ActionInput {
  action: "advance" | "hold" | "resume";
  actor: string;
  expectedVersion: number;
  reason?: string;
}
export class RequestError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function isActive(stage: Stage | null): stage is ActiveStage {
  return activeStages.some((value) => value === stage);
}
type WorkflowState = Pick<Order, "stage" | "heldFrom" | "holdReason">;

// The client names an action. Only this function chooses its destination.
export function transition(order: WorkflowState, input: ActionInput): WorkflowState {
  if (input.action === "resume" && order.stage === "ON_HOLD" && isActive(order.heldFrom)) {
    return { stage: order.heldFrom, heldFrom: null, holdReason: null };
  }
  if (isActive(order.stage)) {
    if (input.action === "advance") {
      return { stage: nextStage[order.stage], heldFrom: null, holdReason: null };
    }
    if (input.action === "hold") {
      const reason = input.reason?.trim();
      if (!reason) throw new RequestError(400, "Enter a reason for the hold.");
      return { stage: "ON_HOLD", heldFrom: order.stage, holdReason: reason };
    }
  }
  throw new RequestError(409, "This action is unavailable at the current stage.");
}
