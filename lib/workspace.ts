import { RequestError } from "./domain";

export type WorkspaceName = "practice" | "demo";
export const workspaceHeader = "X-PaperTrail-Workspace";

// The original API operates on the assignment dataset. The UI always sends its selection.
export function requestWorkspace(request: Request): WorkspaceName {
  const value = request.headers.get(workspaceHeader) ?? "demo";
  if (value !== "practice" && value !== "demo") throw new RequestError(400, "Unknown workspace.");
  return value;
}

export function workspaceForPath(path: string): WorkspaceName {
  return path === "/demo" || path.startsWith("/demo/") ? "demo" : "practice";
}
