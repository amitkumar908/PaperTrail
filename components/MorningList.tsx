import { ArrowRight, Sunrise } from "lucide-react";
import { displayDay } from "@/lib/calendar";
import { serviceLabel } from "@/lib/domain";
import type { RankedOrder } from "@/lib/priority";
import { Status } from "./Status";

export function MorningList({
  rows,
  open,
  children,
}: {
  rows?: RankedOrder[];
  open: (ref: string) => void;
  children: React.ReactNode;
}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>Morning queue</h2>
          <p>Live ranking · Recalculated after each order change</p>
        </div>
        <Sunrise size={22} />
      </div>
      {children}
      {rows?.length === 0 && <p className="empty">All caught up. There are no open orders.</p>}
      <ol className="morning-list">
        {rows?.map((row, index) => (
          <li key={row.reference}>
            <span aria-hidden="true" className="rank">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="rank-content">
              <div className="rank-top">
                <button id={"open-" + row.reference} className="ref-link" onClick={() => open(row.reference)}>
                  {row.reference}
                  <ArrowRight size={14} />
                </button>
                <Status value={row.urgency} />
              </div>
              <p className="rank-customer">
                {row.customerName} · {serviceLabel[row.service]}
              </p>
              <p className="rank-action">
                <strong>
                  {row.reason} {displayDay(row.triggerDate)}
                </strong>
                <span>{row.nextAction}</span>
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
