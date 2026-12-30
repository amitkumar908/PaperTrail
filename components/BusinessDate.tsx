import type { WorkspaceName } from "@/lib/workspace";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useSyncExternalStore } from "react";
import { previewDate, shiftDay } from "@/lib/calendar";

const changeEvent = "papertrail-staff-preview";
function subscribe(notify: () => void) {
  window.addEventListener(changeEvent, notify);
  return () => window.removeEventListener(changeEvent, notify);
}
export function usePreview(workspace: WorkspaceName) {
  const key = changeEvent + "-" + workspace;
  const date = useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(key) || "",
    () => "",
  );
  function select(value: string) {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
    window.dispatchEvent(new Event(changeEvent));
  }
  return { date, select };
}
export function BusinessDate({
  base,
  date,
  select,
}: {
  base: string;
  date: string;
  select: (value: string) => void;
}) {
  function change(value: string) {
    try {
      select(previewDate(value, base) === base ? "" : value);
    } catch {
      /* Keep the last valid selection. */
    }
  }
  const day = date || base;
  return (
    <div className="calendar-control">
      <label>
        <CalendarDays size={16} /> Business date
        <input
          aria-label="Business date"
          type="date"
          min={base}
          max="9999-12-31"
          value={day}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      <button
        className="icon-button"
        aria-label="Previous day"
        disabled={day <= base}
        onClick={() => change(shiftDay(day, -1))}
      >
        <ChevronLeft size={16} />
      </button>
      <button
        className="icon-button"
        aria-label="Next day"
        disabled={day >= "9999-12-31"}
        onClick={() => change(shiftDay(day, 1))}
      >
        <ChevronRight size={16} />
      </button>
      <span>
        {new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeZone: "UTC" }).format(
          new Date(day + "T00:00:00Z"),
        )}
      </span>
    </div>
  );
}
