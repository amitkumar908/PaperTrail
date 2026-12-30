import { RequestError } from "./domain";

export async function respond(work: () => Promise<unknown>) {
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json(await work(), { headers });
  } catch (error) {
    const known = error instanceof RequestError;
    return Response.json(
      { error: known ? error.message : "The request could not be completed." },
      { status: known ? error.status : 500, headers },
    );
  }
}
export async function jsonBody(request: Request): Promise<unknown> {
  if (new URL(request.url).searchParams.has("asOf")) throw new RequestError(400, "Date preview is read-only.");
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    throw new RequestError(415, "Send application/json.");
  }
  try {
    return await request.json();
  } catch {
    throw new RequestError(400, "Invalid JSON.");
  }
}
export type ReferenceContext = { params: Promise<{ reference: string }> };
