import type { Urgency } from "@/lib/domain";
const tone: Record<Urgency, string> = {
  Late: "late",
  "At risk": "risk",
  "On track": "track",
  Delivered: "done",
};
export function Status({ value }: { value: Urgency }) {
  return (
    <span className={"status " + tone[value]}>
      <i aria-hidden="true" />
      {value}
    </span>
  );
}
