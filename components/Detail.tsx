"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Clock3, X } from "lucide-react";
import {
  isActive,
  nextStage,
  serviceLabel,
  serviceDays,
  stageLabel,
  transition,
  type ActionInput,
  type Stage,
} from "@/lib/domain";
import {
  workingDaysAfter,
  workingDaysBetween,
  displayDay,
  deadlineLabel,
  urgency,
} from "@/lib/calendar";
import { ACTOR_LIMIT, REASON_LIMIT } from "@/lib/validation";
import type { StaffOrder } from "@/lib/orders";
import { ApiError, postJson, useResource } from "./client";
import { HOLD_FOLLOW_UP_DAYS } from "@/lib/priority";
import { Progress } from "./Progress";
import { ManageOrder, type ManagementMode } from "./ManageOrder";
import { Status } from "./Status";

interface HistoryItem {
  detail?: string;
  id: number;
  oldStage: Stage;
  newStage: Stage;
  actor: string;
  timestamp: string;
  action: string;
  holdReason: string | null;
}
interface Details {
  requiresEditorKey?: boolean;
  businessDate: string;
  order: StaffOrder & { timing: string };
  history: HistoryItem[];
}

export function Detail({
  preview,
  reference,
  revision,
  refresh,
  onSaved,
  onClose,
}: {
  preview?: string;
  reference: string;
  revision: number;
  refresh: () => void;
  onSaved: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const url = "/api/orders/" + encodeURIComponent(reference);
  const result = useResource<Details>(url, revision);
  const [mode, setMode] = useState<ManagementMode | null>(null);
  const [actor, setActor] = useState("");
  const [editorKey, setEditorKey] = useState("");
  const [reason, setReason] = useState("");
  const [holding, setHolding] = useState(false);
  const [pending, setPending] = useState(false);
  // One confirmed write per open detail. A failed request can be retried in place.
  const submissionLocked = useRef(false);
  const [receipt, setReceipt] = useState("");
  const receiptElement = useRef<HTMLParagraphElement>(null);
  const [message, setMessage] = useState("");
  const [stale, setStale] = useState(false);
  const [draftVersion, setDraftVersion] = useState<number | null>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  useEffect(() => {
    if (receipt) receiptElement.current?.focus({ preventScroll: true });
  }, [receipt]);
  const record = result?.data?.order;
  const order =
    record && preview
      ? {
          ...record,
          urgency: urgency(record.stage, record.due, preview),
          timing: deadlineLabel(record.stage, record.due, preview),
        }
      : record;
  const date = preview || result?.data?.businessDate;
  const followUp =
    order?.stage === "ON_HOLD" ? workingDaysAfter(order.stageSince, HOLD_FOLLOW_UP_DAYS) : null;
  const changedDuringEdit = draftVersion !== null && order && draftVersion !== order.version;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      preview ||
      !order ||
      submissionLocked.current ||
      stale ||
      changedDuringEdit ||
      result?.error
    )
      return;
    const action: ActionInput["action"] =
      order.stage === "ON_HOLD" ? "resume" : holding ? "hold" : "advance";
    const input = {
      actor,
      action,
      expectedVersion: order.version,
      ...(action === "hold" && { reason }),
    };
    submissionLocked.current = true;
    setPending(true);
    setMessage("");
    try {
      await postJson(
        url + "/actions",
        input,
        undefined,
        result?.data?.requiresEditorKey ? editorKey : undefined,
      );
    } catch (error) {
      submissionLocked.current = false;
      setMessage(
        error instanceof ApiError
          ? error.message
          : "Could not confirm the change. Refresh to check its status.",
      );
      setStale(!(error instanceof ApiError) || error.status === 409);
      return;
    } finally {
      setPending(false);
    }
    const destination = transition(order, input).stage;
    setEditorKey("");
    setReceipt(`Saved ${stageLabel[order.stage]} → ${stageLabel[destination]} to order history.`);
    setDraftVersion(null);
    onSaved();
  }

  return (
    <dialog
      ref={dialog}
      className="detail"
      aria-labelledby="detail-heading"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="sheet-top">
        <span className="overline">Order details</span>
        <button autoFocus className="icon-button" aria-label="Close details" onClick={onClose}>
          <X size={19} />
        </button>
      </div>
      <h2 id="detail-heading">{reference}</h2>
      {!result && <p role="status">Loading details…</p>}
      {result?.error && (
        <p role="alert">
          {result.error} <button onClick={refresh}>Retry</button>
        </p>
      )}
      {order && (
        <>
          <p className="subtitle">
            {order.customerName} · {serviceLabel[order.service]}
          </p>
          <div className="detail-tags">
            <span className="stage">{stageLabel[order.stage]}</span>
            <Status value={order.urgency} />
          </div>
          <Progress stage={order.stage === "ON_HOLD" ? order.heldFrom : order.stage} />
          <h3>Customer and service</h3>
          <dl className="facts">
            {[
              ["Customer email", order.email],
              ["Received", displayDay(order.receivedOn, true)],
              ["At stage since", displayDay(order.stageSince, true)],
              ...(date && order.stage !== "DELIVERED"
                ? [
                    [
                      "Time in current stage",
                      workingDaysBetween(order.stageSince, date) + " working days",
                    ],
                  ]
                : []),
              ...(date
                ? [
                    [
                      "Processing time elapsed",
                      workingDaysBetween(
                        order.receivedOn,
                        order.stage === "DELIVERED" ? order.stageSince : date,
                      ) + " working days",
                    ],
                  ]
                : []),
              ["Service target", serviceDays[order.service] + " working days"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h3>Deadlines</h3>
          <dl className="facts">
            {[
              ["Service due", displayDay(order.due, true)],
              ["Service timing", order.timing],
              ...(date && order.stage !== "DELIVERED"
                ? [
                    [
                      order.due < date ? "Working days overdue" : "Working days remaining",
                      String(Math.abs(workingDaysBetween(date, order.due))),
                    ],
                  ]
                : []),
              ["Requested by", order.neededBy ? displayDay(order.neededBy, true) : "Unspecified"],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {order.neededBy && order.neededBy < order.due && (
            <p className="notice">The customer requested completion before the service deadline.</p>
          )}
          {order.related.length > 0 && (
            <p className="notice">
              Possible duplicate of <strong>{order.related.join(", ")}</strong>. Verify both
              references before doing duplicate work.
            </p>
          )}
          {order.stage === "ON_HOLD" && (
            <div className="notice">
              <strong>On hold</strong>
              <p>
                {order.holdReason ??
                  "The imported hold has no recorded reason. Confirm the reason before following up."}
              </p>
              {followUp && (
                <p>
                  {date && followUp < date ? "Follow-up overdue since" : "Follow-up due"}{" "}
                  {displayDay(followUp, true)}.
                </p>
              )}
              {isActive(order.heldFrom) ? (
                <p>Resuming restores {stageLabel[order.heldFrom]}.</p>
              ) : (
                <p>The prior stage needs review before resuming.</p>
              )}
            </div>
          )}
          {preview && <p className="notice">Read-only date preview</p>}
          {order.archivedAt && (
            <p className="notice">Archived {displayDay(order.archivedAt.slice(0, 10), true)}</p>
          )}
          {!preview && !receipt && !mode && !pending && (
            <div className="button-row">
              {!order.archivedAt && order.stage !== "DELIVERED" && (
                <button className="secondary" onClick={() => setMode("edit")}>
                  Edit order
                </button>
              )}
              {!order.imported && !order.archivedAt && (
                <button className="secondary" onClick={() => setMode("archive")}>
                  Archive order
                </button>
              )}
              {order.archivedAt && (
                <button className="secondary" onClick={() => setMode("restore")}>
                  Restore order
                </button>
              )}
            </div>
          )}
          {!preview && !receipt && mode && (
            <ManageOrder
              mode={mode}
              order={order}
              requiresKey={Boolean(result?.data?.requiresEditorKey)}
              refresh={refresh}
              cancel={() => setMode(null)}
              saved={(message) => {
                setReceipt(message);
                setMode(null);
                setDraftVersion(null);
                onSaved();
              }}
            />
          )}
          {!preview && !mode && !order.archivedAt && !receipt && order.stage !== "DELIVERED" && (
            <form className="action-form" onSubmit={submit}>
              <h3>Update order</h3>
              {result?.data?.requiresEditorKey && <p>Demo changes require an editor key.</p>}
              <fieldset
                disabled={pending || stale || Boolean(changedDuringEdit) || Boolean(result?.error)}
              >
                <label>
                  Staff name
                  <input
                    required
                    maxLength={ACTOR_LIMIT}
                    value={actor}
                    placeholder="Enter your name"
                    onChange={(e) => {
                      setActor(e.target.value);
                      setDraftVersion(order.version);
                    }}
                  />
                </label>
                {result?.data?.requiresEditorKey && (
                  <label>
                    Demo editor key
                    <input
                      type="password"
                      required
                      autoComplete="off"
                      value={editorKey}
                      onChange={(event) => setEditorKey(event.target.value)}
                    />
                  </label>
                )}
                {holding && isActive(order.stage) && (
                  <label>
                    Hold reason
                    <textarea
                      required
                      maxLength={REASON_LIMIT}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                )}
                <div className="button-row">
                  <button
                    className="primary"
                    disabled={
                      !actor.trim() ||
                      (result?.data?.requiresEditorKey && !editorKey) ||
                      (holding && !reason.trim()) ||
                      (order.stage === "ON_HOLD" && !isActive(order.heldFrom))
                    }
                  >
                    {pending
                      ? "Saving…"
                      : holding
                        ? "Confirm hold"
                        : order.stage === "ON_HOLD"
                          ? "Resume to " +
                            (order.heldFrom ? stageLabel[order.heldFrom] : "prior stage")
                          : isActive(order.stage)
                            ? "Mark as " + stageLabel[nextStage[order.stage]].toLowerCase()
                            : "Update"}
                    <ArrowRight size={15} />
                  </button>
                  {isActive(order.stage) && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => {
                        setDraftVersion(order.version);
                        setHolding(!holding);
                      }}
                    >
                      {holding ? "Cancel hold" : "Place on hold"}
                    </button>
                  )}
                </div>
              </fieldset>
            </form>
          )}
          {order.stage === "DELIVERED" && <p>This order is complete.</p>}
        </>
      )}
      <div role="status">
        {receipt && (
          <p className="notice" tabIndex={-1} ref={receiptElement}>
            {receipt}{" "}
            {order?.stage !== "DELIVERED" && "Close and reopen this order to make another change."}
          </p>
        )}
        {changedDuringEdit && (
          <p className="notice">
            This order changed while you were editing.
            {actor && <> Draft staff name: {actor}.</>}
            {reason && <> Draft hold reason: {reason}.</>} Review its current stage and history.
            {order?.stage !== "DELIVERED" && (
              <button
                type="button"
                className="secondary"
                onClick={() => {
                  setDraftVersion(order?.version ?? null);
                  setHolding(holding && isActive(order?.stage ?? null));
                }}
              >
                Use updated order
              </button>
            )}
          </p>
        )}
        {message}{" "}
        {stale && (
          <button
            className="secondary"
            onClick={() => {
              setStale(false);
              setMessage("");
              refresh();
            }}
          >
            Refresh details
          </button>
        )}
      </div>
      {result?.data && (
        <section className="history">
          <h3>
            <Clock3 size={17} /> Change history
          </h3>
          <p className="muted">
            {order?.imported
              ? "History starts with the imported snapshot."
              : "History begins at order creation."}{" "}
            Event times are shown in UTC.
          </p>
          {result.data.history.length === 0 ? (
            <p>No changes recorded in PaperTrail.</p>
          ) : (
            <ol>
              {result.data.history.map((e) => (
                <li key={e.id}>
                  <strong>
                    {(
                      {
                        create: "Order created",
                        edit: "Customer information updated",
                        archive: "Order archived",
                        restore: "Order restored",
                      } as Record<string, string>
                    )[e.action] || stageLabel[e.oldStage] + " → " + stageLabel[e.newStage]}
                  </strong>
                  <small>
                    {e.actor} · {new Date(e.timestamp).toISOString().replace("T", " ").slice(0, 19)}{" "}
                    UTC
                  </small>
                  {e.detail && <p>{e.detail}</p>}
                  {e.holdReason && <p>{e.holdReason}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </dialog>
  );
}
