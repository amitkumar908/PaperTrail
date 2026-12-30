import { useRef, useState, type FormEvent } from "react";
import type { StaffOrder } from "@/lib/orders";
import { ApiError, postJson } from "./client";

export type ManagementMode = "edit" | "archive" | "restore";
export function ManageOrder({
  order,
  mode,
  requiresKey,
  cancel,
  saved,
  refresh,
}: {
  order: StaffOrder;
  mode: ManagementMode;
  requiresKey: boolean;
  cancel: () => void;
  saved: (message: string) => void;
  refresh: () => void;
}) {
  const [version] = useState(order.version);
  const lock = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const title = {
    edit: "Edit customer information",
    archive: "Archive order " + order.reference + "?",
    restore: "Restore order " + order.reference + "?",
  }[mode];
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || version !== order.version) return;
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const { editorKey, ...fields } = values;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      await postJson(
        "/api/orders/" + encodeURIComponent(order.reference) + "/management",
        { ...fields, expectedVersion: version, action: mode },
        undefined,
        String(editorKey || ""),
      );
      saved(
        {
          edit: "Customer information updated.",
          archive: "Order archived.",
          restore: "Order restored.",
        }[mode],
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to confirm the change. Review the latest details.",
      );
      refresh();
      lock.current = false;
      setPending(false);
    }
  }
  return (
    <form className="action-form" onSubmit={submit}>
      <h3>{title}</h3>
      {mode === "archive" && (
        <p className="notice">
          This order will leave the active register, daily queue and customer tracking. Staff can
          restore it from Archived orders.
        </p>
      )}
      {mode === "restore" && (
        <p className="notice">
          Return this order to its previous stage and reopen customer tracking.
        </p>
      )}
      <fieldset disabled={pending || order.version !== version}>
        {mode === "edit" && (
          <>
            <label>
              Customer full name
              <input
                name="customerName"
                defaultValue={order.customerName}
                required
                maxLength={120}
              />
            </label>
            <label>
              Customer email
              <input
                name="email"
                type="email"
                defaultValue={order.email}
                required
                maxLength={254}
              />
            </label>
            <label>
              Requested date
              <input
                name="neededBy"
                type="date"
                min={order.receivedOn}
                defaultValue={order.neededBy || ""}
              />
            </label>
          </>
        )}
        {mode === "archive" && (
          <label>
            Archive reason
            <textarea name="reason" required maxLength={500} />
          </label>
        )}
        <label>
          Staff name
          <input name="actor" required maxLength={80} />
        </label>
        {requiresKey && (
          <label>
            Demo editor key
            <input name="editorKey" required type="password" autoComplete="off" />
          </label>
        )}
        <button className="primary">
          {pending
            ? "Saving…"
            : { edit: "Confirm changes", archive: "Confirm archive", restore: "Confirm restore" }[
                mode
              ]}
        </button>
      </fieldset>
      {error && (
        <p role="alert" className="notice">
          {error}
        </p>
      )}
      {order.version !== version && (
        <p role="alert">
          Another employee updated this order. Cancel and review the current details.
        </p>
      )}
      <button type="button" className="secondary" disabled={pending} onClick={cancel}>
        Cancel
      </button>
    </form>
  );
}
