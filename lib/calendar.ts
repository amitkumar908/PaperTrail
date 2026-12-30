import { RequestError, serviceDays, type Order, type Urgency } from "./domain";

export const RISK_WINDOW_DAYS = 2;

export function calendarDay(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Expected a YYYY-MM-DD calendar date.");
  const day = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value) {
    throw new Error("Invalid calendar date.");
  }
  return value;
}

function isWorkingDay(day: Date) {
  return day.getUTCDay() !== 0 && day.getUTCDay() !== 6;
}

export function workingDaysAfter(start: string, count: number): string {
  const day = new Date(calendarDay(start) + "T00:00:00Z");
  for (let added = 0; added < count; ) {
    day.setUTCDate(day.getUTCDate() + 1);
    if (isWorkingDay(day)) added++;
  }
  return day.toISOString().slice(0, 10);
}
export function dueDate(order: Pick<Order, "receivedOn" | "service">): string {
  return workingDaysAfter(order.receivedOn, serviceDays[order.service]);
}
export function urgency(stage: Order["stage"], due: string, today: string): Urgency {
  if (stage === "DELIVERED") return "Delivered";
  if (due < today) return "Late";
  return due <= (today >= "9999-12-29" ? "9999-12-31" : workingDaysAfter(today, RISK_WINDOW_DAYS))
    ? "At risk"
    : "On track";
}
export function displayDay(day: string, long = false): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: long ? "long" : "short",
    ...(long && { year: "numeric" }),
  }).format(new Date(day + "T00:00:00Z"));
}

export function deadlineLabel(stage: Order["stage"], due: string, today: string): string {
  if (stage === "DELIVERED") return "Completed";
  if (due === today) return "Due today";
  const difference = (Date.parse(due) - Date.parse(today)) / 86_400_000;
  if (difference === 1) return "Due tomorrow";
  const count = Math.abs(workingDaysBetween(today, due));
  if (due < today && !count) return "Past due since " + displayDay(due);
  return `${count} working day${count === 1 ? "" : "s"} ${due < today ? "overdue" : "remaining"}`;
}

// Signed weekday count in (earlier, later], including the partial week.
export function workingDaysBetween(start: string, end: string) {
  const days = Math.abs(Date.parse(end) - Date.parse(start)) / 86_400_000;
  let count = Math.floor(days / 7) * 5;
  const cursor = new Date(start < end ? start : end);
  for (let i = 0; i < days % 7; i++) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (isWorkingDay(cursor)) count++;
  }
  return start <= end ? count : -count;
}

export function shiftDay(value: string, offset: number) {
  const date = new Date(calendarDay(value) + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function previewDate(value: string | null, base: string) {
  if (value === null) return base;
  try {
    if (value >= base && calendarDay(value)) return value;
  } catch {
    /* Return the same validation message for malformed dates. */
  }
  throw new RequestError(400, "Choose the business date or a valid future calendar date.");
}
