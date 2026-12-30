// @vitest-environment jsdom
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { Workspace } from "../components/Workspace";
import { order } from "./fixture";
import { summarize, totals } from "../lib/orders";

const rows = summarize([order()], "2027-01-11");
const list = { orders: rows, counts: totals(rows), businessDate: "2027-01-11" };

it("searches names and partial references, combines a card filter, and resets", async () => {
  const all = summarize(
    [
      order({ reference: "PT-1007", customerName: "Priya Nair" }),
      order({ reference: "PT-1008", customerName: "Priya Nair", receivedOn: "2026-12-01" }),
      order({ reference: "PT-1001", customerName: "Asha", stage: "DELIVERED" }),
    ],
    list.businessDate,
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const params = new URL(url, "http://localhost").searchParams;
      const orders = all.filter(
        (r) =>
          (!params.has("urgency") || r.urgency === params.get("urgency")) &&
          (params.get("stage") !== "OPEN" || r.stage !== "DELIVERED"),
      );
      return Response.json({ ...list, orders, counts: totals(all) });
    }),
  );
  render(<Workspace />);
  await screen.findByText("PT-1007");
  const search = screen.getByLabelText("Search");
  fireEvent.change(search, { target: { value: "  pRiYa  " } });
  expect(screen.getByText("Showing 2 of 3 orders")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Late" }));
  await screen.findByText("Showing 1 of 3 orders");
  expect(screen.getByText("PT-1008")).toBeTruthy();
  expect((screen.getByLabelText("Urgency") as HTMLSelectElement).value).toBe("Late");
  fireEvent.click(screen.getByRole("button", { name: "Open orders" }));
  await screen.findByText("Showing 2 of 3 orders");
  expect((screen.getByLabelText("Stage") as HTMLSelectElement).value).toBe("OPEN");
  fireEvent.change(search, { target: { value: "1007" } });
  expect(screen.getByText("PT-1007")).toBeTruthy();
  expect(screen.queryByText("PT-1008")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
  expect(screen.getByText("Showing 2 of 3 orders")).toBeTruthy();
  fireEvent.change(search, { target: { value: "unmatched" } });
  fireEvent.click(screen.getByRole("button", { name: "Clear all filters" }));
  await screen.findByText("3 total · 1 delivered");
  expect((search as HTMLInputElement).value).toBe("");
});

it("coalesces return events, refreshes on notification and releases listeners on exit", async () => {
  let notify!: (event: { data: string }) => void;
  const close = vi.fn();
  vi.stubGlobal(
    "BroadcastChannel",
    class {
      set onmessage(handler: typeof notify) {
        notify = handler;
      }
      close = close;
    },
  );
  const fetcher = vi.fn(async (url: string) => {
    expect(url).toContain("/api/orders?");
    return Response.json(list);
  });
  vi.stubGlobal("fetch", fetcher);
  const view = render(<Workspace />);
  await screen.findByText("TEST-01");
  fireEvent.change(screen.getByLabelText("Stage"), { target: { value: "RECEIVED" } });
  await screen.findByText("TEST-01");
  fireEvent.focus(window);
  fireEvent(document, new Event("visibilitychange"));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
  act(() => notify({ data: "changed" }));
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(4));
  expect(fetcher.mock.lastCall?.[0]).toContain("stage=RECEIVED");
  view.unmount();
  fireEvent.focus(window);
  await new Promise((resolve) => setTimeout(resolve, 65));
  expect(fetcher).toHaveBeenCalledTimes(4);
  expect(close).toHaveBeenCalledOnce();
});

it("ignores an older register response that arrives after the current filter result", async () => {
  let finish!: (r: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((r) => {
            finish = r;
          }),
      )
      .mockResolvedValueOnce(Response.json({ ...list, orders: [] })),
  );
  render(<Workspace />);
  fireEvent.change(screen.getByLabelText("Stage"), { target: { value: "DELIVERED" } });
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
  await screen.findByText("No orders match your current search and filters.");
  expect(screen.getByText("Showing 0 of 1 orders")).toBeTruthy();
  expect(fetcher.mock.calls.some(([url]) => url.endsWith("stage=ON_HOLD&urgency=Late"))).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Reset" }));
  await screen.findByRole("button", { name: "TEST-01" });
});
it("counts only selected rows on the morning dashboard and keeps the global denominator", async () => {
  const all = summarize(
    [order(), order({ reference: "TEST-02", receivedOn: "2026-12-01" })],
    "2027-01-11",
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        ...list,
        scope: "queue",
        counts: totals(all),
        orders: [
          {
            ...all[1],
            triggerDate: all[1].due,
            reason: "Service due",
            nextAction: "Review documents.",
          },
        ],
      }),
    ),
  );
  render(<Workspace morning />);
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

it("locks immediately, releases on failure and ends the edit after a successful retry", async () => {
  let answer!: (response: Response) => void;
  let writes = 0;
  let version = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.endsWith("/actions")) {
      writes++;
      return new Promise<Response>((resolve) => { answer = resolve; });
    }
    return Response.json(url.endsWith("TEST-01")
      ? { order: { ...rows[0], version, stage: version ? "ISSUED" : "SUBMITTED" }, history: [] }
      : list);
  }));
  render(<Workspace />);
  fireEvent.click(await screen.findByRole("button", { name: "TEST-01" }));
  fireEvent.change(await screen.findByLabelText("Staff name"), { target: { value: "Reviewer" } });
  const submit = screen.getByRole("button", { name: "Mark as issued" }) as HTMLButtonElement;
  act(() => {
    fireEvent.submit(submit.form!);
    fireEvent.submit(submit.form!);
  });
  expect(writes).toBe(1);
  expect(submit.matches(":disabled")).toBe(true);
  await act(async () => answer(Response.json({ error: "Try again" }, { status: 500 })));
  await screen.findByText("Try again");
  fireEvent.click(submit);
  expect(writes).toBe(2);
  version = 1;
  await act(async () => answer(Response.json({ version })));
  await screen.findByText("Issued", { selector: ".detail-tags .stage" });
  expect(screen.queryByRole("button", { name: "Mark as delivered" })).toBeNull();
  fireEvent.focus(window);
  await waitFor(() => expect(screen.queryByLabelText("Staff name")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: "Close details" }));
  fireEvent.click(screen.getByRole("button", { name: "TEST-01" }));
  const next = await screen.findByRole("button", { name: "Mark as delivered" });
  expect(next.matches(":disabled")).toBe(true);
  expect((screen.getByLabelText("Staff name") as HTMLInputElement).value).toBe("");
});

it("preserves the employee and reason and requires review before using a changed version", async () => {
  let version = 0;
  const writes: { expectedVersion: number; reason: string }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/actions")) {
        writes.push(JSON.parse(String(init?.body)));
        return Response.json({ version: 2 });
      }
      return Response.json(
        url.endsWith("TEST-01")
          ? {
              businessDate: list.businessDate,
              order: { ...rows[0], stage: version ? "SUBMITTED" : "RECEIVED", version },
              history: [],
            }
          : list,
      );
    }),
  );
  render(<Workspace />);
  fireEvent.click(await screen.findByRole("button", { name: "TEST-01" }));
  fireEvent.change(await screen.findByLabelText("Staff name"), { target: { value: "Reviewer" } });
  fireEvent.click(screen.getByRole("button", { name: "Place on hold" }));
  fireEvent.change(screen.getByLabelText("Hold reason"), { target: { value: "Check scan" } });
  version = 1;
  fireEvent.focus(window);
  const review = await screen.findByRole("button", { name: "Use updated order" });
  expect(
    (screen.getByRole("button", { name: "Confirm hold" }) as HTMLButtonElement).disabled ||
      screen.getByRole("button", { name: "Confirm hold" }).matches(":disabled"),
  ).toBe(true);
  fireEvent.click(review);
  expect((screen.getByLabelText("Staff name") as HTMLInputElement).value).toBe("Reviewer");
  expect((screen.getByLabelText("Hold reason") as HTMLTextAreaElement).value).toBe("Check scan");
  fireEvent.click(screen.getByRole("button", { name: "Confirm hold" }));
  await waitFor(() => expect(writes).toHaveLength(1));
  expect(writes[0]).toMatchObject({ expectedVersion: 1, reason: "Check scan", actor: "Reviewer" });
});

it.each([
  [0, 0],
  [3, 3],
  [10, 10],
  [11, 10],
  [40, 10],
])("summarizes a queue with %i open orders", async (open, selected) => {
  const register = summarize(
    [
      ...Array.from({ length: open }, (_, i) => order({ reference: "CASE-" + i })),
      order({ stage: "DELIVERED" }),
    ],
    list.businessDate,
  );
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        ...list,
        scope: "queue",
        counts: totals(register),
        orders: register
          .slice(0, selected)
          .map((r) => ({
            ...r,
            triggerDate: r.due,
            reason: "Service due",
            nextAction: "Review documents.",
          })),
      }),
    ),
  );
  render(<Workspace morning />);
  await screen.findByText(`${selected} of ${open}`);
  expect(
    screen.getByText("At risk in queue").closest(".metric")?.querySelector("strong")?.textContent,
  ).toBe(String(selected));
});
it("requires attribution, reports a stale action and reloads the actual details", async () => {
  const fetcher = vi.fn(async (url: string) => {
    if (url.endsWith("actions"))
      return Response.json({ error: "Changed elsewhere" }, { status: 409 });
    return Response.json(
      url.endsWith("TEST-01")
        ? { businessDate: list.businessDate, order: rows[0], history: [] }
        : list,
    );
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

it("enters and exits staff preview with every mutation control hidden", async () => {
  const fetcher = vi.fn(async (url: string) => Response.json(url.endsWith("TEST-01")
    ? { order: rows[0], businessDate:list.businessDate, history:[] } : list));
  vi.stubGlobal("fetch", fetcher);
  render(<Workspace/>);
  fireEvent.click(await screen.findByRole("button",{name:"Next day"}));
  await screen.findByText(/Previewing deadlines as of 12 January/);
  expect(screen.queryByRole("button",{name:"+ Add order"})).toBeNull();
  fireEvent.click(await screen.findByRole("button",{name:"TEST-01"}));
  await screen.findByText("Read-only date preview");
  expect(screen.queryByLabelText("Staff name")).toBeNull();
  expect(screen.queryByRole("button",{name:"Edit order"})).toBeNull();
  fireEvent.click(screen.getByRole("button",{name:"Close details"}));
  fireEvent.click(screen.getByRole("button",{name:"Exit preview"}));
  await screen.findByRole("button",{name:"+ Add order"});
  expect(fetcher.mock.calls.every(([url]) => !url.endsWith("/actions"))).toBe(true);
});

it("recovers an uncertain intake result with exactly the original key and payload", async () => {
  const bodies: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/orders" && init?.method === "POST") {
      bodies.push(String(init.body));
      if (bodies.length === 1) throw new TypeError("Connection lost after sending");
      return Response.json({ reference: "PT-1013" });
    }
    return Response.json(list);
  }));
  render(<Workspace/>);
  await screen.findByText("TEST-01");
  fireEvent.click(screen.getByRole("button",{name:"+ Add order"}));
  fireEvent.change(screen.getByLabelText("Customer full name"),{target:{value:"Test Customer"}});
  fireEvent.change(screen.getByLabelText("Email address"),{target:{value:"test@example.com"}});
  fireEvent.change(screen.getByLabelText("Staff member name"),{target:{value:"Reviewer"}});
  fireEvent.click(screen.getByRole("button",{name:"Create order"}));
  await screen.findByRole("alert");
  expect((screen.getByLabelText("Customer full name") as HTMLInputElement).value).toBe("Test Customer");
  fireEvent.click(screen.getByRole("button",{name:"Retry submission"}));
  await screen.findByRole("button",{name:"View newly created order"});
  expect(bodies).toHaveLength(2);
  expect(bodies[0]).toBe(bodies[1]);
  expect(JSON.parse(bodies[1]).requestId).toMatch(/^[0-9a-f-]{36}$/);
});
