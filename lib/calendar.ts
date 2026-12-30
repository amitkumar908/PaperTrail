import { serviceDays, type Order, type Urgency } from "./domain";

export const RISK_WINDOW_DAYS = 2;

export function calendarDay(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Expected a YYYY-MM-DD calendar date.");
  const day = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value) {
    throw new Error("Invalid calendar date.");
  }
  return value;
}

export function workingDaysAfter(start: string, count: number): string {
  const day = new Date(calendarDay(start) + "T00:00:00Z");
  for (let added = 0; added < count; ) {
    day.setUTCDate(day.getUTCDate() + 1);
    if (day.getUTCDay() !== 0 && day.getUTCDay() !== 6) added++;
  }
  return day.toISOString().slice(0, 10);
}
export function dueDate(order: Pick<Order, "receivedOn" | "service">): string {
  return workingDaysAfter(order.receivedOn, serviceDays[order.service]);
}
export function urgency(stage: Order["stage"], due: string, today: string): Urgency {
  if (stage === "DELIVERED") return "Delivered";
  if (due < today) return "Late";
  return due <= workingDaysAfter(today, RISK_WINDOW_DAYS) ? "At risk" : "On track";
}
export function displayDay(day: string, long = false): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: long ? "long" : "short",
    ...(long && { year: "numeric" }),
  }).format(new Date(day + "T00:00:00Z"));
}
