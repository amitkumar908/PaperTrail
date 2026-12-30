import type { StaffOrder } from "./orders";

export const sortLabels = {
  reference: "Order reference",
  dueAsc: "Earliest deadline",
  dueDesc: "Latest deadline",
  newReceipt: "Newest received",
  oldReceipt: "Oldest received",
  name: "Customer name",
};
export const initialFilters = {
  service: "",
  receivedFrom: "",
  receivedTo: "",
  dueFrom: "",
  dueTo: "",
  sort: "reference" as keyof typeof sortLabels,
};
const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export function registerRows(rows: StaffOrder[], search: string, f: typeof initialFilters) {
  const term = normalize(search);
  const matches = rows.filter(
    (row) =>
      [row.reference, row.customerName, row.email].some((value) =>
        normalize(value).includes(term),
      ) &&
      (!f.service || row.service === f.service) &&
      (!f.receivedFrom || row.receivedOn >= f.receivedFrom) &&
      (!f.receivedTo || row.receivedOn <= f.receivedTo) &&
      (!f.dueFrom || row.due >= f.dueFrom) &&
      (!f.dueTo || row.due <= f.dueTo),
  );
  return matches.sort((a, b) => {
    let order = 0;
    switch (f.sort) {
      case "dueAsc":
        order = a.due.localeCompare(b.due);
        break;
      case "dueDesc":
        order = b.due.localeCompare(a.due);
        break;
      case "oldReceipt":
        order = a.receivedOn.localeCompare(b.receivedOn);
        break;
      case "newReceipt":
        order = b.receivedOn.localeCompare(a.receivedOn);
        break;
      case "name":
        order = a.customerName.localeCompare(b.customerName, "en", { sensitivity: "base" });
        break;
    }
    return order || a.reference.localeCompare(b.reference);
  });
}
