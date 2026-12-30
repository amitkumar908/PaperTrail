import { expect, it } from "vitest";
import { initialFilters, registerRows, sortLabels } from "../lib/register";
import { summarize } from "../lib/orders";
import { order } from "./fixture";

const rows = summarize(
  [
    order({ reference: "PT-2", customerName: "Zed", receivedOn: "2027-01-11" }),
    order({ reference: "PT-1", customerName: "A   Customer" }),
  ],
  "2027-01-11",
);
it("normalizes partial name and email search and intersects inclusive receipt and due bounds", () => {
  expect(registerRows(rows, "a customer", initialFilters)).toEqual([rows[1]]);
  expect(
    registerRows(rows, " @EXAMPLE ", {
      ...initialFilters,
      service: "FINGERPRINT",
      receivedFrom: "2027-01-08",
      receivedTo: "2027-01-08",
      dueTo: "2027-01-13",
    }),
  ).toEqual([rows[1]]);
  expect(registerRows(rows, "pt-", { ...initialFilters, dueFrom: "2027-01-15" })).toEqual([]);
});
it.each(Object.keys(sortLabels) as (keyof typeof sortLabels)[])(
  "sorts %s deterministically without modifying input",
  (sort) => {
    const expected = ["newReceipt", "dueDesc"].includes(sort) ? rows : [rows[1], rows[0]];
    expect(registerRows(rows, "", { ...initialFilters, sort })).toEqual(expected);
  },
);
