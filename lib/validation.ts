import { calendarDay } from "./calendar";
import { serviceDays, type Service } from "./domain";
import { RequestError, type ActionInput } from "./domain";

export const ACTOR_LIMIT = 80;
export const REASON_LIMIT = 500;

export function objectWithKeys(value: unknown, allowed: string[]): Record<string, unknown> {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !allowed.includes(key))
  ) {
    throw new RequestError(400, "Unexpected request fields.");
  }
  return value as Record<string, unknown>;
}
export function field(value: unknown, label: string, limit: number) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > limit) {
    throw new RequestError(400, `Enter a valid ${label} (up to ${limit} characters).`);
  }
  return value.trim();
}
export function parseAction(value: unknown): ActionInput {
  const body = objectWithKeys(value, ["action", "actor", "expectedVersion", "reason"]);
  const { action, expectedVersion } = body;
  if (action !== "advance" && action !== "hold" && action !== "resume") {
    throw new RequestError(400, "Unknown action.");
  }
  if (
    typeof expectedVersion !== "number" ||
    !Number.isSafeInteger(expectedVersion) ||
    expectedVersion < 0
  ) {
    throw new RequestError(400, "Expected a nonnegative integer version.");
  }
  if (action !== "hold" && "reason" in body)
    throw new RequestError(400, "A reason belongs to a hold only.");
  const actor = field(body.actor, "staff name", ACTOR_LIMIT);
  return {
    action,
    actor,
    expectedVersion,
    ...(action === "hold" && { reason: field(body.reason, "hold reason", REASON_LIMIT) }),
  };
}
export function normalizeReference(value: string) {
  return value.trim().toUpperCase();
}
export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}
export function parseLookup(value: unknown) {
  const body = objectWithKeys(value, ["reference", "email"]);
  return {
    reference: normalizeReference(field(body.reference, "reference", 64)),
    email: normalizeEmail(field(body.email, "email", 254)),
  };
}

function dateField(value: unknown, label: string) {
  try {
    return calendarDay(typeof value === "string" ? value : "");
  } catch {
    throw new RequestError(400, "Enter a valid " + label + ".");
  }
}
export function customerFields(body: Record<string, unknown>, received: string) {
  const customerName = field(body.customerName, "customer name", 120);
  const email = normalizeEmail(field(body.email, "email address", 254));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new RequestError(400, "Enter a valid email address.");
  const neededBy =
    body.neededBy == null || body.neededBy === ""
      ? null
      : dateField(body.neededBy, "requested date");
  if (neededBy && neededBy < received)
    throw new RequestError(400, "Requested date must be on or after receipt.");
  return { customerName, email, neededBy };
}
export function parseCreate(value: unknown, today: string) {
  const body = objectWithKeys(value, [
    "requestId",
    "customerName",
    "email",
    "service",
    "receivedOn",
    "neededBy",
    "actor",
  ]);
  const requestId = field(body.requestId, "request ID", 36);
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(requestId))
    throw new RequestError(400, "Invalid request ID.");
  if (typeof body.service !== "string" || !Object.hasOwn(serviceDays, body.service))
    throw new RequestError(400, "Select a valid service.");
  const receivedOn = dateField(body.receivedOn, "received date");
  if (receivedOn > today) throw new RequestError(400, "Received date cannot be in the future.");
  return {
    requestId,
    ...customerFields(body, receivedOn),
    receivedOn,
    service: body.service as Service,
    actor: field(body.actor, "staff name", ACTOR_LIMIT),
  };
}
