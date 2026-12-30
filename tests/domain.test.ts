import { previewDate, shiftDay } from "../lib/calendar";
import { describe, expect, it, vi } from "vitest";
import {
  activeStages,
  transition,
  type ActionInput,
  type Stage,
  type Service,
} from "../lib/domain";
import { calendarDay, dueDate, urgency, workingDaysAfter } from "../lib/calendar";
import { businessDate } from "../lib/config";
import { deadlineLabel } from "../lib/calendar";

it("describes service timing using weekdays and the supplied date", () => {
  const today = "2027-01-11";
  expect(
    ["2027-01-07", today, "2027-01-12", "2027-01-18", "2027-01-06"].map((due) =>
      deadlineLabel("ON_HOLD", due, today),
    ),
  ).toEqual([
    "2 working days overdue",
    "Due today",
    "Due tomorrow",
    "5 working days remaining",
    "3 working days overdue",
  ]);
  expect(deadlineLabel("ISSUED", "2027-01-08", today)).toBe("1 working day overdue");
  expect(deadlineLabel("SUBMITTED", "2027-01-04", "2027-01-01")).toBe("1 working day remaining");
  expect(deadlineLabel("ISSUED", "2027-01-08", "2027-01-10")).toBe("Past due since 8 Jan");
  expect(deadlineLabel("RECEIVED", "2027-01-04", "2026-12-31")).toBe("2 working days remaining");
  expect(deadlineLabel("DELIVERED", "2027-01-01", today)).toBe("Completed");
});
import { order } from "./fixture";
import seed from "../orders.json";

describe("working calendar", () => {
  it.each(["2027-01-08", "2027-01-09", "2027-01-10"])("starts after %s on Monday", (receipt) => {
    expect(workingDaysAfter(receipt, 1)).toBe("2027-01-11");
  });
  it("counts weekday holidays across a year boundary", () => {
    expect(workingDaysAfter("2026-12-31", 2)).toBe("2027-01-04");
  });
  it.each(["2027-02-29", "2027-2-01", "garbage", "2027-13-01"])("rejects %s", (value) => {
    expect(() => calendarDay(value)).toThrow();
  });
  it("changes risk with the server day and rejects invalid overrides", () => {
    try {
      vi.stubEnv("BUSINESS_DATE", "2027-01-14");
      expect(urgency("SUBMITTED", "2027-01-13", businessDate())).toBe("Late");
      vi.stubEnv("BUSINESS_DATE", "");
      expect(() => businessDate()).toThrow();
    } finally {
      vi.unstubAllEnvs();
    }
  });
  it.each([
    ["2027-01-07", "Late"],
    ["2027-01-08", "At risk"],
    ["2027-01-12", "At risk"],
    ["2027-01-13", "On track"],
  ])("Friday window classifies %s as %s, including held work", (due, status) => {
    expect(urgency("ON_HOLD", due, "2027-01-08")).toBe(status);
    expect(urgency("DELIVERED", due, "2027-01-08")).toBe("Delivered");
  });
  it("matches every original reference against the assignment's independent estimates", () => {
    const expected = [
      ["2027-01-07", "Late"],
      ["2027-01-11", "At risk"],
      ["2027-01-12", "At risk"],
      ["2027-01-18", "On track"],
      ["2026-12-30", "Delivered"],
      ["2027-01-15", "On track"],
      ["2027-01-13", "At risk"],
      ["2027-01-13", "At risk"],
      ["2027-01-06", "Late"],
      ["2027-01-08", "Late"],
      ["2027-01-22", "On track"],
      ["2027-01-08", "Late"],
    ];
    expect(
      seed.map((row) => {
        const due = dueDate({ receivedOn: row.receivedOn, service: row.service as Service });
        return [due, urgency(row.stage as Stage, due, "2027-01-11")];
      }),
    ).toEqual(expected);
  });
});

const input = (action: ActionInput["action"]): ActionInput => ({
  action,
  actor: "Reviewer",
  expectedVersion: 0,
});
describe("workflow", () => {
  it.each(activeStages)("advances or holds and restores %s", (stage) => {
    const path = [...activeStages, "DELIVERED"];
    expect(transition(order({ stage }), input("advance")).stage).toBe(
      path[path.indexOf(stage) + 1],
    );
    const held = transition(order({ stage }), { ...input("hold"), reason: "  Check scan " });
    expect(held).toEqual({ stage: "ON_HOLD", heldFrom: stage, holdReason: "Check scan" });
    expect(transition(held, input("resume"))).toEqual({ stage, heldFrom: null, holdReason: null });
  });
  it("recovers a legacy hold only from a valid active stage", () => {
    const held = order({ stage: "ON_HOLD", heldFrom: "DOCS_CHECKED" });
    expect(transition(held, input("resume")).stage).toBe("DOCS_CHECKED");
    for (const heldFrom of [null, "ON_HOLD", "DELIVERED"] as const) {
      expect(() => transition({ ...held, heldFrom }, input("resume"))).toThrow();
    }
  });
  it("rejects terminal actions, repeated holds, held advance, active resume and blank holds", () => {
    for (const action of ["advance", "hold", "resume"] as const) {
      expect(() => transition(order({ stage: "DELIVERED" }), input(action))).toThrow();
    }
    for (const action of ["hold", "advance"] as const) {
      expect(() => transition(order({ stage: "ON_HOLD" }), input(action))).toThrow();
    }
    expect(() => transition(order(), input("resume"))).toThrow();
    expect(() => transition(order(), { ...input("hold"), reason: "  " })).toThrow();
  });
});

it("bounds staff preview and steps through leap days and year boundaries in UTC", () => {
  expect(previewDate(null, "2027-01-11")).toBe("2027-01-11");
  expect(() => previewDate("2027-01-10", "2027-01-11")).toThrow();
  expect(() => previewDate("2027-02-29", "2027-01-11")).toThrow();
  expect(shiftDay("2028-02-28", 1)).toBe("2028-02-29");
  expect(shiftDay("2027-01-01", -1)).toBe("2026-12-31");
});
