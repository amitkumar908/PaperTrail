import type { Order } from "../lib/domain";

export function order(overrides: Partial<Order> = {}): Order {
  return {
    reference: "TEST-01",
    customerName: "Test Customer",
    email: "case@example.test",
    stage: "RECEIVED",
    service: "FINGERPRINT",
    receivedOn: "2027-01-08",
    stageSince: "2027-01-08",
    neededBy: null,
    heldFrom: null,
    holdReason: null,
    version: 0,
    ...overrides,
  };
}
