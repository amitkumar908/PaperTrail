import { ChevronRight } from "lucide-react";
import { deadlineLabel, displayDay } from "@/lib/calendar";
import { serviceLabel, stageLabel } from "@/lib/domain";
import type { StaffOrder } from "@/lib/orders";
import { Status } from "./Status";

export function OrderTable({
  date,
  rows,
  open,
}: {
  date: string;
  rows: StaffOrder[];
  open: (reference: string) => void;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {[
              "Reference",
              "Customer / Service",
              "Stage",
              "Received",
              "Service due",
              "Urgency",
              "Requested by",
            ].map((s) => (
              <th key={s}>{s}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.reference}>
              <td data-label="Reference">
                <button id={"open-" + row.reference} className="ref-link" onClick={() => open(row.reference)}>
                  {row.reference}
                  <ChevronRight size={13} />
                </button>
                {!!row.related.length && (
                  <small className="duplicate">Check {row.related.join(", ")}</small>
                )}
              </td>
              <td data-label="Customer / Service">
                <strong>{row.customerName}</strong>
                <small>{serviceLabel[row.service]}</small>
              </td>
              <td data-label="Stage">
                <span className="stage">{stageLabel[row.stage]}</span>
              </td>
              <td data-label="Received">{displayDay(row.receivedOn, true)}</td>
              <td data-label="Service due">{displayDay(row.due, true)}<small>{deadlineLabel(row.stage, row.due, date)}</small></td>
              <td data-label="Urgency">
                <Status value={row.urgency} />
              </td>
              <td data-label="Requested by">{row.neededBy ? displayDay(row.neededBy) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
