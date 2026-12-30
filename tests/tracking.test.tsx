// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Tracking } from "../components/Tracking";
import { customerView } from "../lib/customer";
import { order } from "./fixture";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function fill() {
  fireEvent.change(screen.getByLabelText("Order reference"), { target: { value: "PT-1001" } });
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: "case@example.test" },
  });
}
const held = customerView(
  order({
    stage: "ON_HOLD",
    reference: "PT-1001",
    receivedOn: "2026-12-21",
    holdReason: "Internal only",
  }),
  "2027-01-11",
);

it("only posts credentials to tracking and clears a previous result on edit or miss", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(Response.json(held))
    .mockResolvedValueOnce(
      Response.json({ error: "No order matches those details." }, { status: 404 }),
    );
  vi.stubGlobal("fetch", fetcher);
  render(<Tracking />);
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Track order" }));
  await screen.findByText("Processing is on hold");
  expect(screen.getByText(/service estimate has passed/)).toBeTruthy();
  expect(screen.queryByText("Internal only")).toBeNull();
  fireEvent.change(screen.getByLabelText("Order reference"), { target: { value: "PT-1002" } });
  expect(screen.queryByText("Processing is on hold")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Track order" }));
  await screen.findByRole("alert");
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual(["/api/track", "/api/track"]);
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({
    reference: "PT-1001",
    email: "case@example.test",
  });
});
it("discards a late-arriving response after editing the input", async () => {
  let resolve!: (response: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((done) => {
          resolve = done;
        }),
    ),
  );
  render(<Tracking />);
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Track order" }));
  expect((screen.getByRole("button", { name: "Looking up…" }) as HTMLButtonElement).disabled).toBe(
    true,
  );
  fireEvent.change(screen.getByLabelText("Email address"), {
    target: { value: "other@example.test" },
  });
  await act(async () => resolve(Response.json(held)));
  expect(screen.queryByText("Processing is on hold")).toBeNull();
});
it("describes delivered orders as complete", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Response.json(customerView(order({ stage: "DELIVERED" }), "2027-01-11"))),
  );
  render(<Tracking />);
  fill();
  fireEvent.click(screen.getByRole("button", { name: "Track order" }));
  await screen.findByText("Processing is complete.");
  expect(screen.queryByText(/estimate has passed/)).toBeNull();
  expect(screen.getByLabelText("Processing stages").querySelector('[aria-current="step"]')?.textContent).toContain("Delivered");
  fireEvent.click(screen.getByRole("button", { name: "Track another order" }));
  expect(document.activeElement).toBe(screen.getByLabelText("Order reference"));
  expect(screen.queryByText("Processing is complete.")).toBeNull();
});
