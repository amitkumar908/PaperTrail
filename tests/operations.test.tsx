// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Workspace } from "../components/Workspace";
import { order } from "./fixture";
import { summarize, totals } from "../lib/orders";

const rows = summarize([order()], "2027-01-11");
const list = { orders: rows, counts: totals(rows), businessDate: "2027-01-11" };

it("coalesces return events, refreshes on notification and releases listeners on exit", async () => {
  let notify!: (event: {data: string}) => void;
  const close = vi.fn();
  vi.stubGlobal("BroadcastChannel", class {
    set onmessage(handler: typeof notify) { notify = handler; }
    close = close;
  });
  const fetcher = vi.fn(async (url: string) => {
    expect(url).toContain("/api/orders?");
    return Response.json(list);
  });
  vi.stubGlobal("fetch", fetcher);
  const view = render(<Workspace/>);
  await screen.findByText("TEST-01");
  fireEvent.change(screen.getByLabelText("Stage"), {target:{value:"RECEIVED"}});
  await screen.findByText("TEST-01");
  fireEvent.focus(window);
  fireEvent(document, new Event("visibilitychange"));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
  act(() => notify({data:"changed"}));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(4));
  expect(fetcher.mock.lastCall?.[0]).toContain("stage=RECEIVED");
  view.unmount();
  fireEvent.focus(window);
  await new Promise(resolve => setTimeout(resolve, 65));
  expect(fetcher).toHaveBeenCalledTimes(4);
  expect(close).toHaveBeenCalledOnce();
});

it("ignores an older register response that arrives after the current filter result", async () => {
  let finish!: (r: Response) => void;
  vi.stubGlobal("fetch", vi.fn().mockImplementationOnce(() => new Promise(r => {finish=r;}))
    .mockResolvedValueOnce(Response.json({...list, orders:[]})));
  render(<Workspace/>);
  fireEvent.change(screen.getByLabelText("Stage"), {target:{value:"DELIVERED"}});
  await screen.findByText("Showing 0 of 1 orders");
  await act(async () => finish(Response.json(list)));
  expect(screen.queryByText("TEST-01")).toBeNull();
});
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("loads the register, combines filters, shows empty results and resets", async () => {
  const fetcher = vi.fn(async (url: string) =>
    Response.json(url.includes("urgency") ? { ...list, orders: [] } : list),
  );
  vi.stubGlobal("fetch", fetcher);
  render(<Workspace />);
  expect(screen.getByText("Loading orders…")).toBeTruthy();
  await screen.findByRole("button", { name: "TEST-01" });
  fireEvent.change(screen.getByLabelText("Stage"), { target: { value: "ON_HOLD" } });
  fireEvent.change(screen.getByLabelText("Urgency"), { target: { value: "Late" } });
  await screen.findByText("No orders match these filters.");
  expect(screen.getByText("Showing 0 of 1 orders")).toBeTruthy();
  expect(fetcher.mock.calls.some(([url]) => url.endsWith("stage=ON_HOLD&urgency=Late"))).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  await screen.findByRole("button", { name: "TEST-01" });
});
it("counts only selected rows on the morning dashboard and keeps the global denominator", async () => {
  const all = summarize([order(), order({reference:"TEST-02",receivedOn:"2026-12-01"})], "2027-01-11");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({
    ...list, scope:"queue", counts:totals(all), orders:[{...all[1], triggerDate:all[1].due, reason:"Service due", nextAction:"Review documents."}],
  })));
  render(<Workspace morning/>);
  await screen.findByText("1 of 2");
  expect(screen.getByText("Late in queue").closest(".metric")?.textContent).toContain("1");
  expect(screen.getByText("At risk in queue").closest(".metric")?.textContent).toContain("0");
});
it("offers retry for a failed list request", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(Response.json(list)),
  );
  render(<Workspace />);
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await screen.findByRole("button", { name: "TEST-01" });
});
it("requires attribution, reports a stale action and reloads the actual details", async () => {
  const fetcher = vi.fn(async (url: string) => {
    if (url.endsWith("actions"))
      return Response.json({ error: "Changed elsewhere" }, { status: 409 });
    return Response.json(url.endsWith("TEST-01") ? { order: rows[0], history: [] } : list);
  });
  vi.stubGlobal("fetch", fetcher);
  render(<Workspace />);
  fireEvent.click(await screen.findByRole("button", { name: "TEST-01" }));
  const advance = await screen.findByRole("button", { name: "Mark as documents checked" });
  expect((advance as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Staff name"), { target: { value: "Reviewer" } });
  fireEvent.click(advance);
  await screen.findByText("Changed elsewhere");
  fireEvent.click(screen.getByRole("button", { name: "Refresh details" }));
  await waitFor(() =>
    expect(fetcher.mock.calls.filter(([url]) => url.endsWith("TEST-01"))).toHaveLength(2),
  );
  await screen.findByRole("button", { name: "Mark as documents checked" });
  fireEvent.click(screen.getByRole("button", { name: "Close details" }));
  await waitFor(() => {
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "TEST-01" }));
  });
});
