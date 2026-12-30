import { afterEach, beforeEach, expect, it } from "vitest";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import type { D1Database } from "@cloudflare/workers-types";
import worker from "../hosting/worker";

let sqlite: DatabaseSync;
const editorKey = "test fixture only".repeat(3);

// Exercise the Worker's actual SQL with SQLite. A D1 batch is one transaction.
function prepared(sql: string, values: SQLInputValue[] = []) {
  return {
    bind: (...args: SQLInputValue[]) => prepared(sql, args),
    first: () => sqlite.prepare(sql).get(...values),
    all: () => ({ results: sqlite.prepare(sql).all(...values) }),
    execute: () => {
      if (/^SELECT/i.test(sql)) return { ...prepared(sql, values).all(), meta: {} };
      const { changes } = sqlite.prepare(sql).run(...values);
      return { results: [], meta: { changes } };
    },
  };
}
const db = {
  prepare: prepared,
  batch(statements: ReturnType<typeof prepared>[]) {
    sqlite.exec("BEGIN");
    try {
      const rows = statements.map((stmt) => stmt.execute());
      sqlite.exec("COMMIT");
      return rows;
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw error;
    }
  },
} as unknown as D1Database;
function call(path: string, body?: unknown, key?: string, configured: string | undefined = editorKey) {
  return worker.fetch(new Request("https://demo.example" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(key && { Authorization: "Bearer " + key }) },
    body: JSON.stringify(body),
  }), { DB: db, PAPERTRAIL_EDITOR_KEY: configured });
}
beforeEach(async () => {
  sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync("drizzle").filter(file => file.endsWith(".sql")).sort())
    sqlite.exec(readFileSync("drizzle/" + file, "utf8"));
  expect((await call("/api/demo/seed", {}, editorKey)).status).toBe(200);
});
afterEach(() => sqlite.close());
const detail = "/api/orders/PT-1006";
const advance = { action: "advance", expectedVersion: 0, actor: "Demo operator" };

it("keeps the hosted seed, ranked queue and public tracking projection consistent", async () => {
  const queue = await (await call("/api/orders?scope=queue")).json();
  expect(queue.counts).toEqual({ total: 12, open: 11, late: 4, atRisk: 4, onTrack: 3, onHold: 2, delivered: 1 });
  expect(queue.orders.map((r: {reference: string}) => r.reference)).toEqual(
    [1009,1001,1004,1012,1010,1002,1003,1007,1008,1011].map((n) => "PT-" + n));
  const tracked = await call("/api/track", { reference: "pt-1003", email: " MEI.TANAKA@example.com " });
  expect(await tracked.json()).toEqual({ reference: "PT-1003", estimatedDue: "2027-01-12",
    progress: "Order received", nextStep: "Your documents are awaiting review.", service: "Fingerprint", status: "At risk" });
});

it("rejects public writes, invalid keys and unconfigured editor access", async () => {
  for (const response of [await call(detail + "/actions", advance), await call(detail + "/actions", advance, "wrong"),
    await call(detail + "/actions", advance, editorKey, ""), await call("/api/demo/seed", {})])
    expect(response.status).toBe(403);
  expect((await (await call(detail)).json()).order.version).toBe(0);
});

it("commits only one same-version action, and preserves edits on repeat seeding", async () => {
  const responses = await Promise.all([1,2].map(() => call(detail + "/actions", advance, editorKey)));
  expect(responses.map((r) => r.status).sort()).toEqual([200,409]);
  await call("/api/demo/seed", {}, editorKey);
  const result = await (await call(detail)).json();
  expect(result.order).toMatchObject({ stage: "ISSUED", version: 1 });
  expect(result.history).toHaveLength(1);
  expect(result.history[0]).toMatchObject({ actor: "Demo operator", oldStage: "SUBMITTED", newStage: "ISSUED" });
});

it("rolls back the audit insertion when the conditional row update fails", async () => {
  sqlite.exec(`CREATE TRIGGER fail_update BEFORE UPDATE ON "Order" BEGIN SELECT RAISE(ABORT,'fixture'); END`);
  expect((await call(detail + "/actions", advance, editorKey)).status).toBe(500);
  const result = await (await call(detail)).json();
  expect(result.order).toMatchObject({ stage: "SUBMITTED", version: 0 });
  expect(result.history).toEqual([]);
});

it("requires editor access throughout intake, editing and reversible archival", async () => {
  const body = { requestId: crypto.randomUUID(), actor: "Staff", service: "FINGERPRINT", receivedOn: "2027-01-11", neededBy: null, customerName: "Demo", email: "demo@example.com" };
  expect((await call("/api/orders", body)).status).toBe(403);
  const { reference } = await (await call("/api/orders", body, editorKey)).json();
  expect(reference).toBe("PT-1013");
  expect(await (await call("/api/orders", body, editorKey)).json()).toEqual({ reference });
  const url = "/api/orders/" + reference;
  for (const [version, fields] of [
    { action: "edit", customerName: "Corrected", email: body.email, neededBy: null },
    { action: "archive", reason: "Cancelled" }, { action: "restore" },
  ].entries()) {
    const input = { ...fields, actor: "Staff", expectedVersion: version };
    expect((await call(url + "/management", input)).status).toBe(403);
    expect((await call(url + "/management", input, editorKey)).status).toBe(200);
    expect((await call("/api/track", { reference, email: body.email })).status).toBe(version === 1 ? 404 : 200);
  }
  expect((await (await call(url)).json()).history).toHaveLength(4);
});

it("isolates the hosted practice view and leaves Demo fully operational", async () => {
  const practice = (path: string, body?: unknown) => worker.fetch(new Request("https://demo.example" + path, {
    method: body ? "POST" : "GET", headers: {"X-PaperTrail-Workspace":"practice","Content-Type":"application/json", Authorization:"Bearer " + editorKey},
    body: body ? JSON.stringify(body) : undefined,
  }), {DB:db,PAPERTRAIL_EDITOR_KEY:editorKey});
  expect((await (await practice("/api/orders")).json()).counts.total).toBe(0);
  expect((await practice(detail)).status).toBe(404);
  expect((await practice(detail + "/actions",advance)).status).toBe(404);
  expect((await practice(detail + "/management",{action:"edit"})).status).toBe(404);
  expect((await practice("/api/track",{reference:"PT-1003",email:"mei.tanaka@example.com"})).status).toBe(404);
  const input = {requestId:crypto.randomUUID(),customerName:"Practice",email:"practice@example.com",receivedOn:"2027-01-11",service:"FINGERPRINT",actor:"Reviewer"};
  const {reference} = await (await practice("/api/orders",input)).json();
  expect((await (await practice("/api/orders?scope=queue")).json()).orders).toMatchObject([{reference}]);
  expect((await call("/api/orders",input,editorKey)).status).toBe(409);
  expect((await (await call("/api/orders")).json()).counts.total).toBe(12);
  expect((await call(detail + "/actions",advance,editorKey)).status).toBe(200);
});
