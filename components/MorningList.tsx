import { ArrowRight, Sunrise } from "lucide-react";
import { displayDay } from "@/lib/calendar";
import { stageLabel, serviceLabel } from "@/lib/domain";
import { HOLD_FOLLOW_UP_DAYS, type RankedOrder } from "@/lib/priority";
import { Status } from "./Status";

export function MorningList({
  rows,
  open,
  children,
  businessDate,
}: {
  rows?: RankedOrder[];
  open: (ref: string) => void;
  children: React.ReactNode;
  businessDate?: string;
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
      <details className="priority-help">
        <summary>How priorities work</summary>
        <p>
          Open orders come first by their earliest service deadline, customer-requested date or hold
          follow-up. Follow-up is due {HOLD_FOLLOW_UP_DAYS} working days after entering hold. On the
          same date, we explain a follow-up first, then a customer request, then a service deadline.
        </p>
        <p>
          When two orders share a priority date, the one in its stage longer comes first, then the
          earlier reference. The list updates when order data changes.
        </p>
      </details>
      {rows?.length === 0 && <p className="empty">All caught up. There are no open orders.</p>}
      <ol className="morning-list">
        {rows?.map((row, index) => (
          <li key={row.reference}>
            <span aria-hidden="true" className="rank">
              {String(index + 1).padStart(2, "0")}
            </span>
            <div className="rank-content">
              <div className="rank-top">
                <button
                  id={"open-" + row.reference}
                  className="ref-link"
                  onClick={() => open(row.reference)}
                >
                  {row.reference}
                  <ArrowRight size={14} />
                </button>
                {row.stage === "ON_HOLD" && <span className="muted">Service status</span>}
                <Status value={row.urgency} />
              </div>
              <p className="rank-customer">
                {row.customerName} · {serviceLabel[row.service]} · {stageLabel[row.stage]}
              </p>
              <p className="muted">Service due {displayDay(row.due, true)}{row.neededBy && " · Customer requested " + displayDay(row.neededBy, true)}</p>
              <p className="rank-action">
                <strong>
                  {row.reason === "Follow-up due" && businessDate && row.triggerDate < businessDate
                    ? "Follow-up overdue since"
                    : row.reason}{" "}
                  {displayDay(row.triggerDate)}
                </strong>
                <span>{row.nextAction}</span>
              </p>
              {row.followUp && row.reason !== "Follow-up due" && (
                <p className="muted">Hold follow-up due {displayDay(row.followUp)}</p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
