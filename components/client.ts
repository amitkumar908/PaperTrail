import { useEffect, useState } from "react";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...options, cache: "no-store" });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(response.status, body.error ?? "Request failed. Try again.");
  }
  return response.json();
}
export function postJson<T>(url: string, value: unknown, signal?: AbortSignal) {
  return requestJson<T>(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(value),
    signal,
  });
}

// Ignore obsolete responses when the operator changes filters or opens a different order.
export function useResource<T>(url: string, revision: number) {
  const key = url + "#" + revision;
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    requestJson<T>(url, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ key, data });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult({ key, error: "Could not load orders. Please try again." });
      });
    return () => controller.abort();
  }, [key, url]);
  return result?.key === key ? result : undefined;
}
