import type { WorkspaceName } from "./workspace";
import { RequestError } from "./domain";
import type { parseCreate } from "./validation";

export type CreateInput = ReturnType<typeof parseCreate>;
export async function payloadDigest({ requestId, ...fields }: CreateInput) {
  void requestId;
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(fields)),
  );
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
// Reserve the twelve supplied references even if hosted intake runs before seed import.
// SQLite serializes writers. Allocate the next numeric reference inside the INSERT itself.
export const insertOrder = `INSERT INTO "Order"
  (reference, customerName, email, neededBy, service, receivedOn, stageSince, stage, imported, createKey, createDigest, workspace)
  SELECT 'PT-' || (MAX(1012, COALESCE(MAX(CAST(substr(reference,4) AS INTEGER)),0))+1),
    ?, ?, ?, ?, ?, ?, 'RECEIVED', 0, ?, ?, ? FROM "Order"
  WHERE reference GLOB 'PT-[0-9]*' AND substr(reference,4) NOT GLOB '*[^0-9]*'
  ON CONFLICT(createKey) DO NOTHING`;
export function insertValues(input: CreateInput, digest: string, workspace: WorkspaceName) {
  return [
    input.customerName,
    input.email,
    input.neededBy,
    input.service,
    input.receivedOn,
    input.receivedOn,
    input.requestId,
    digest,
    workspace,
  ];
}
export const creationEvent = `INSERT INTO OrderEvent (orderReference, actor, action, oldStage, newStage)
  SELECT reference, ?, 'create', 'RECEIVED', 'RECEIVED' FROM "Order" WHERE createKey=? AND changes()=1`;
export const creationReceipt = 'SELECT reference, createDigest, workspace FROM "Order" WHERE createKey=?';
export function confirmCreation(row: { reference: string; createDigest: string | null; workspace: string }, digest: string, workspace: WorkspaceName) {
  if (row.workspace !== workspace || row.createDigest !== digest)
    throw new RequestError(409, "This submission was already used for different order details.");
  return { reference: row.reference };
}
