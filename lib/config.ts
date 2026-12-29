import { calendarDay } from "./calendar";

export function businessDate(): string {
  return calendarDay(process.env.BUSINESS_DATE ?? "2027-01-11");
}
