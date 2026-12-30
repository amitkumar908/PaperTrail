import { workspaceForPath, workspaceHeader } from "@/lib/workspace";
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
  const headers = new Headers(options?.headers);
  headers.set(workspaceHeader, workspaceForPath(window.location.pathname));
  const response = await fetch(url, { ...options, headers, cache: "no-store" });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new ApiError(response.status, body.error ?? "Request failed. Try again.");
  }
  return response.json();
}
export function postJson<T>(url: string, value: unknown, signal?: AbortSignal, editorKey?: string) {
  return requestJson<T>(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(editorKey && { Authorization: "Bearer " + editorKey }),
    },
    body: JSON.stringify(value),
    signal,
  });
}

// Ignore obsolete responses when the operator changes filters or opens a different order.
export function useResource<T>(url: string, revision: number) {
  const [result, setResult] = useState<{ url: string; data?: T; error?: string }>();
  useEffect(() => {
    const controller = new AbortController();
    requestJson<T>(url, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ url, data });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setResult((previous) => ({
            url,
            data: previous?.url === url ? previous.data : undefined,
            error: "Could not refresh order data. Retry to see the latest changes.",
          }));
      });
    return () => controller.abort();
  }, [revision, url]);
  return result?.url === url ? result : undefined;
}
