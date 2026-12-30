import { RequestError, type ActionInput } from "./domain";

export const ACTOR_LIMIT = 80;
export const REASON_LIMIT = 500;

function objectWithKeys(value: unknown, allowed: string[]): Record<string, unknown> {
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
function field(value: unknown, label: string, limit: number) {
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
