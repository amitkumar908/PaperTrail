"use client";
import { useRef, useState } from "react";
import { Navigation } from "./Navigation";
import { RegisterOptions } from "./RegisterOptions";
import { initialFilters, registerRows } from "@/lib/register";
import {
  Activity,
  PauseCircle,
  PackageCheck,
  CheckCircle2,
  Clock3,
  Layers3,
  ListFilter,
  RotateCcw,
  Rows3,
  TriangleAlert,
} from "lucide-react";
import { stageLabel, stages, urgencies } from "@/lib/domain";
import { displayDay } from "@/lib/calendar";
import { totals, type StaffOrder } from "@/lib/orders";
import { BusinessDate, usePreview } from "./BusinessDate";
import { OrderTable } from "./OrderTable";
import { AddOrder } from "./AddOrder";
import { Detail } from "./Detail";
import { useResource } from "./client";
import { useOrderSync } from "./useOrderSync";
import { MorningList } from "./MorningList";
import type { RankedOrder } from "@/lib/priority";

type ListData = {
  requiresEditorKey?: boolean;
  businessDate: string;
  counts: ReturnType<typeof totals>;
} & (
  | { scope: "all" | "archived"; orders: StaffOrder[] }
  | { scope: "queue"; orders: RankedOrder[] }
);

export function Workspace({
  demo = false,
  morning = false,
  archived = false,
}: {
  demo?: boolean;
  morning?: boolean;
  archived?: boolean;
}) {
  const addOpener = useRef<HTMLElement | null>(null);
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState("");
  const [stage, setStage] = useState("");
  const [urgency, setUrgency] = useState("");
  const [options, setOptions] = useState(initialFilters);
  const [search, setSearch] = useState("");
  const [reference, setReference] = useState<string | null>(null);
  const workspace = demo ? "demo" : "practice";
  const prefix = demo ? "/demo" : "";
  const { revision, refresh, changed } = useOrderSync(workspace);
  const preview = usePreview(workspace);
  const query = new URLSearchParams();
  if (stage) query.set("stage", stage);
  if (urgency) query.set("urgency", urgency);
  if (archived) query.set("scope", "archived");
  if (morning) query.set("scope", "queue");
  if (preview.date) query.set("asOf", preview.date);
  const result = useResource<ListData>("/api/orders?" + query, revision);
  const data = result?.data;
  const [calendarBase, setCalendarBase] = useState("");
  if (data && data.businessDate !== calendarBase) setCalendarBase(data.businessDate);
  const counts = data?.scope === "queue" ? totals(data.orders) : data?.counts;
  const filtered = Boolean(
    stage ||
      urgency ||
      search.trim() ||
      options.service ||
      options.receivedFrom ||
      options.receivedTo ||
      options.dueFrom ||
      options.dueTo,
  );
  const matches = registerRows(data?.orders ?? [], search, options);
  function resetFilters() {
    setOptions(initialFilters);
    setStage("");
    setUrgency("");
    setSearch("");
  }
  function openAdd() {
    addOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setAdding(true);
  }
  function closeAdd() {
    setAdding(false);
    requestAnimationFrame(() => addOpener.current?.focus());
  }
  function closeDetails() {
    setReference(null);
    // A refresh may replace the original button or remove a delivered case from the queue.
    requestAnimationFrame(() => {
      const opener = document.getElementById("open-" + reference);
      (opener ?? document.getElementById("workspace-title"))?.focus();
    });
  }
  const feedback = !result ? (
    <p className="empty" role="status">
      Loading orders…
    </p>
  ) : (
    result.error && (
      <p className="empty" role="alert">
        {result.error} <button onClick={refresh}>Retry</button>
      </p>
    )
  );

  return (
    <div className="workspace">
      <Navigation
        demo={demo}
        current={morning ? prefix + "/morning" : archived ? prefix + "/archived" : prefix || "/"}
        add={data && !preview.date ? openAdd : undefined}
      />
      <main className="main-area">
        <header className="topbar">
          <span>
            <span className="work-dot" />
            {demo ? "Assignment demo" : "Internal operations"}
          </span>
          {calendarBase && (
            <BusinessDate base={calendarBase} date={preview.date} select={preview.select} />
          )}
        </header>
        <div className="content">
          {preview.date && (
            <div className="preview-banner" role="status">
              Previewing deadlines as of {displayDay(preview.date, true)}. Read-only.{" "}
              <button className="secondary" onClick={() => preview.select("")}>
                Exit preview
              </button>
            </div>
          )}
          <div className="page-heading">
            {!morning && !archived && !preview.date && (
              <button
                className="primary add-order"
                disabled={!data}
                onClick={openAdd}
              >
                + Add order
              </button>
            )}
            <h1 id="workspace-title" tabIndex={-1}>
              {morning ? "Today’s 10" : archived ? "Archived orders" : demo ? "Demo orders" : "Order register"}
            </h1>
            <p>
              {morning
                ? "The next ten open orders to work, in priority order."
                : archived
                  ? "Review archived cases and restore them to the active register."
                  : demo ? "Explore the supplied assignment orders and their processing history." : "Review document orders, deadlines and stage changes."}
            </p>
          </div>
          {created && (
            <div className="preview-banner" role="status">
              Order {created} created successfully.{" "}
              <button className="secondary" onClick={() => setReference(created)}>
                View newly created order
              </button>
            </div>
          )}
          {!archived && (
            <div className={"metrics" + (morning ? "" : " register-metrics")}>
              {[
                ...(!morning
                  ? [{ title: "Total orders", value: counts?.total, icon: Rows3, tone: "blue" }]
                  : []),
                {
                  title: morning ? "Selected today" : "Open orders",
                  value:
                    morning && data ? `${data.orders.length} of ${data.counts.open}` : counts?.open,
                  icon: Layers3,
                  tone: "blue",
                },
                {
                  title: morning ? "Late in queue" : "Late",
                  value: counts?.late,
                  icon: TriangleAlert,
                  tone: "red",
                },
                {
                  title: morning ? "At risk in queue" : "At risk",
                  value: counts?.atRisk,
                  icon: Clock3,
                  tone: "amber",
                },
                {
                  title: morning ? "On track in queue" : "On track",
                  value: counts?.onTrack,
                  icon: CheckCircle2,
                  tone: "green",
                },
                ...(!morning
                  ? [
                      { title: "On hold", value: counts?.onHold, icon: PauseCircle, tone: "amber" },
                      {
                        title: "Delivered",
                        value: counts?.delivered,
                        icon: PackageCheck,
                        tone: "blue",
                      },
                    ]
                  : []),
              ].map((m) => {
                const content = (
                  <>
                    <span className="metric-top">
                      <span>{m.title}</span>
                      <m.icon size={17} />
                    </span>
                    <strong id={`metric-count-${m.title.replaceAll(" ", "-")}`}>
                      {m.value ?? "—"}
                    </strong>
                  </>
                );
                if (morning)
                  return (
                    <div key={m.title} className={"metric " + m.tone}>
                      {content}
                    </div>
                  );
                const stageValue =
                  (
                    {
                      "Open orders": "OPEN",
                      "On hold": "ON_HOLD",
                      Delivered: "DELIVERED",
                    } as Record<string, string>
                  )[m.title] || "";
                const urgencyValue = ["Late", "At risk", "On track"].includes(m.title)
                  ? m.title
                  : "";
                const active =
                  m.title === "Total orders"
                    ? !filtered
                    : stage === stageValue && urgency === urgencyValue;
                return (
                  <button
                    key={m.title}
                    className={"metric " + m.tone}
                    aria-pressed={active}
                    aria-label={m.title}
                    aria-describedby={`metric-count-${m.title.replaceAll(" ", "-")}`}
                    onClick={() => {
                      if (m.title === "Total orders") resetFilters();
                      else {
                        setStage(stageValue);
                        setUrgency(urgencyValue);
                      }
                    }}
                  >
                    {content}
                  </button>
                );
              })}
            </div>
          )}
          {!morning && !archived && (
            <p className="metric-caption">
              Urgency counts cover open orders. On hold includes cases across all three urgency
              categories.
            </p>
          )}
          {morning ? (
            <MorningList
              businessDate={preview.date || data?.businessDate}
              rows={data?.scope === "queue" ? data.orders : undefined}
              open={setReference}
            >
              {feedback}
            </MorningList>
          ) : (
            <section className="panel" aria-label="Order register">
              <div className="panel-head">
                <div>
                  <h2>{archived ? "Archive" : "All orders"}</h2>
                  <p>
                    {data
                      ? filtered
                        ? `Showing ${matches.length} of ${data.counts.total} orders`
                        : `${data.counts.total} total · ${data.counts.delivered} delivered`
                      : "Order list"}
                  </p>
                </div>
                <Rows3 size={19} />
              </div>
              <div className="filters">
                <ListFilter size={17} aria-hidden="true" />
                <div className="filter-field search-field">
                  <label htmlFor="search">Search</label>
                  <input
                    id="search"
                    type="search"
                    value={search}
                    placeholder="Reference, name or email"
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  {search && (
                    <button
                      className="ref-link"
                      aria-label="Clear search"
                      onClick={() => setSearch("")}
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="filter-field">
                  <label htmlFor="stage">Stage</label>
                  <select id="stage" value={stage} onChange={(e) => setStage(e.target.value)}>
                    <option value="">All stages</option>
                    <option value="OPEN">All open stages</option>
                    {stages.map((s) => (
                      <option key={s} value={s}>
                        {stageLabel[s]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="filter-field">
                  <label htmlFor="urgency">Urgency</label>
                  <select id="urgency" value={urgency} onChange={(e) => setUrgency(e.target.value)}>
                    <option value="">All urgencies</option>
                    {urgencies.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <RegisterOptions filters={options} change={setOptions} />
                <button
                  className="reset"
                  disabled={!filtered && options.sort === "reference"}
                  onClick={resetFilters}
                >
                  <RotateCcw size={13} />
                  Reset
                </button>
              </div>
              {feedback}
              {data &&
                (matches.length ? (
                  <OrderTable
                    date={preview.date || data.businessDate}
                    rows={matches}
                    open={setReference}
                  />
                ) : (
                  <div className="empty">
                    <p>
                      {filtered
                        ? "No orders match your current search and filters."
                        : "There are no orders in the register."}
                    </p>
                    {!archived && !preview.date && (
                      <button className="secondary" onClick={openAdd}>
                        + Add order
                      </button>
                    )}
                    {filtered && (
                      <button className="secondary" onClick={resetFilters}>
                        Clear all filters
                      </button>
                    )}
                  </div>
                ))}
            </section>
          )}
          <p className="date-note">
            <Activity size={14} />
            Deadlines and stage dates use the workspace business date. Audit events use actual
            server time.
          </p>
        </div>
      </main>
      {adding && !preview.date && data && (
        <AddOrder
          today={data.businessDate}
          requiresKey={Boolean(data.requiresEditorKey)}
          onClose={closeAdd}
          onCreated={(ref) => {
            setAdding(false);
            setCreated(ref);
            resetFilters();
            changed();
          }}
        />
      )}
      {reference && (
        <Detail
          preview={preview.date}
          key={reference}
          reference={reference}
          revision={revision}
          refresh={refresh}
          onSaved={changed}
          onClose={closeDetails}
        />
      )}
    </div>
  );
}
