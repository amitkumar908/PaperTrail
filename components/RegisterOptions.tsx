import { serviceLabel } from "@/lib/domain";
import { initialFilters, sortLabels } from "@/lib/register";

export function RegisterOptions({
  filters,
  change,
}: {
  filters: typeof initialFilters;
  change: (f: typeof initialFilters) => void;
}) {
  return (
    <>
      <label className="filter-field">
        Service
        <select
          value={filters.service}
          onChange={(e) => change({ ...filters, service: e.target.value })}
        >
          <option value="">All services</option>
          {Object.entries(serviceLabel).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="filter-field">
        Sort by
        <select
          value={filters.sort}
          onChange={(e) => change({ ...filters, sort: e.target.value as keyof typeof sortLabels })}
        >
          {Object.entries(sortLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <details className="range-filters">
        <summary>
          Date ranges
          {(filters.receivedFrom || filters.receivedTo || filters.dueFrom || filters.dueTo) &&
            " · active"}
        </summary>
        <div>
          {(["receivedFrom", "receivedTo", "dueFrom", "dueTo"] as const).map((key, index) => (
            <label className="filter-field" key={key}>
              {["Received from", "Received through", "Due from", "Due through"][index]}
              <input
                type="date"
                value={filters[key]}
                onChange={(e) => change({ ...filters, [key]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </details>
    </>
  );
}
