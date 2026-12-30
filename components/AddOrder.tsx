import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { dueDate, displayDay } from "@/lib/calendar";
import { serviceDays, serviceLabel, type Service } from "@/lib/domain";
import { ApiError, postJson } from "./client";

export function AddOrder({
  today,
  requiresKey,
  onClose,
  onCreated,
}: {
  today: string;
  requiresKey: boolean;
  onClose: () => void;
  onCreated: (reference: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [requestId] = useState(() => crypto.randomUUID());
  const [receivedOn, setReceived] = useState(today);
  const [service, setService] = useState<Service>("FINGERPRINT");
  const [neededBy, setNeeded] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const lock = useRef(false);
  const retryBody = useRef<Record<string, unknown> | null>(null);
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  let due = "";
  try {
    due = dueDate({ service, receivedOn });
  } catch {
    /* Incomplete date entry. */
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = new FormData(event.currentTarget);
    const body = retryBody.current ?? {
      requestId,
      service,
      receivedOn,
      neededBy,
      customerName: form.get("customerName"),
      email: form.get("email"),
      actor: form.get("actor"),
    };
    lock.current = true;
    setPending(true);
    setError("");
    try {
      const result = await postJson<{ reference: string }>(
        "/api/orders",
        body,
        undefined,
        String(form.get("editorKey") || ""),
      );
      onCreated(result.reference);
    } catch (err) {
      const unknown = !(err instanceof ApiError) || err.status >= 500;
      if (unknown) {
        retryBody.current = body;
        setUncertain(true);
      }
      setError(
        unknown
          ? "Creation could not be confirmed. Retry this submission to recover its reference."
          : (err as ApiError).message,
      );
      lock.current = false;
      setPending(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="detail"
      aria-labelledby="add-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!pending) onClose();
      }}
    >
      <div className="sheet-top">
        <span className="overline">Order intake</span>
        <button
          disabled={pending}
          className="icon-button"
          aria-label="Close add order"
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <h2 id="add-title">Add order</h2>
      <form className="action-form" onSubmit={submit}>
        <fieldset disabled={pending || uncertain}>
          <legend>Customer information</legend>
          <label>
            Customer full name
            <input name="customerName" required maxLength={120} />
          </label>
          <label>
            Email address
            <input name="email" required type="email" maxLength={254} />
          </label>
        </fieldset>
        <fieldset disabled={pending || uncertain}>
          <legend>Service information</legend>
          <label>
            Service type
            <select value={service} onChange={(e) => setService(e.target.value as Service)}>
              {Object.entries(serviceDays).map(([key, days]) => (
                <option key={key} value={key}>
                  {key === "FINGERPRINT" ? "Fingerprinting" : serviceLabel[key as Service]} · {days}{" "}
                  working days
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        <fieldset disabled={pending || uncertain}>
          <legend>Important dates</legend>
          <label>
            Received on
            <input
              type="date"
              required
              max={today}
              value={receivedOn}
              onChange={(e) => setReceived(e.target.value)}
            />
          </label>
          <label>
            Customer needed-by date (optional)
            <input
              type="date"
              min={receivedOn}
              value={neededBy}
              onChange={(e) => setNeeded(e.target.value)}
            />
          </label>
          {due && (
            <p className="deadline-preview" aria-live="polite">
              Service due <strong>{displayDay(due, true)}</strong>
            </p>
          )}
          {neededBy && due && neededBy < due && (
            <p className="notice">
              Customer requested a date earlier than the service target. Confirm feasibility.
            </p>
          )}
        </fieldset>
        <fieldset disabled={pending || uncertain}>
          <legend>Staff information</legend>
          <label>
            Staff member name
            <input name="actor" required maxLength={80} />
          </label>
        </fieldset>
        {requiresKey && (
          <label>
            Demo editor key
            <input name="editorKey" required type="password" autoComplete="off" />
          </label>
        )}
        {error && (
          <p role="alert" className="notice">
            {error}
          </p>
        )}
        <div className="button-row">
          <button className="primary" disabled={pending}>
            {pending ? "Creating…" : uncertain ? "Retry submission" : "Create order"}
          </button>
          <button type="button" className="secondary" disabled={pending} onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
