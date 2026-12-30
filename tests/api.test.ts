import { POST as manage } from "../app/api/orders/[reference]/management/route";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { PrismaClient } from "@prisma/client";
import { importOrders } from "../lib/import-orders";
import { order } from "./fixture";
import seed from "../orders.json";
import { POST as create, GET as list } from "../app/api/orders/route";
import { GET as detail } from "../app/api/orders/[reference]/route";
import { POST as action } from "../app/api/orders/[reference]/actions/route";
import { POST as track } from "../app/api/track/route";

// Replace the server client before any handler imports it. Only the temp client is constructed.
vi.mock("../lib/db", () => ({
  get db() {
    return testDb;
  },
}));
const dir = mkdtempSync(join(tmpdir(), "papertrail-tests-"));
const file = join(dir, "test.db");
const testDb = new PrismaClient({ datasourceUrl: "file:" + file.replaceAll("\\", "/") });
const base = "http://localhost/api/";
const json = (body: unknown) =>
  new Request(base, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
const context = (reference: string) => ({ params: Promise.resolve({ reference }) });
const submit = (reference: string, body: unknown) => action(json(body), context(reference));
const advance = { action: "advance", expectedVersion: 0, actor: "  Demo Reviewer  " };

beforeAll(() => {
  vi.stubEnv("BUSINESS_DATE", "2027-01-11");
  const sql = new DatabaseSync(file);
  try {
    for (const folder of readdirSync("prisma/migrations").filter(path => /^\d/.test(path)).sort())
      sql.exec(readFileSync(join("prisma/migrations", folder, "migration.sql"), "utf8"));
  } finally {
    sql.close();
  }
});
beforeEach(async () => {
  await testDb.orderEvent.deleteMany();
  await testDb.order.deleteMany();
  await importOrders(testDb, seed);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await testDb.$disconnect();
  rmSync(dir, { recursive: true, force: true });
});

describe("internal order handlers", () => {
  it("keeps the open stage filter global and recomputes hold follow-ups without changing the deadline", async () => {
    const read = async (query: string) =>
      (await list(new Request(base + "orders?" + query))).json();
    const open = await read("stage=OPEN");
    expect(open.counts.total).toBe(12);
    expect(open.orders).toHaveLength(11);
    expect(open.orders.some((r: { stage: string }) => r.stage === "DELIVERED")).toBe(false);
    expect((await submit("PT-1006", { ...advance, action: "hold", reason: "Review" })).status).toBe(
      200,
    );
    const held = await read("scope=queue");
    expect(held.orders.find((r: { reference: string }) => r.reference === "PT-1006")).toMatchObject(
      {
        due: "2027-01-15",
        urgency: "On track",
        followUp: "2027-01-13",
        reason: "Follow-up due",
      },
    );
    expect(
      (await submit("PT-1006", { ...advance, action: "resume", expectedVersion: 1 })).status,
    ).toBe(200);
    const resumed = await read("scope=queue");
    expect(resumed.orders.map((r: { reference: string }) => r.reference)).not.toContain("PT-1006");
  });
  it("returns the global seed queue, keeps late badges and promotes the next case after delivery", async () => {
    const queue = async () =>
      (await (await list(new Request(base + "orders?scope=queue"))).json()).orders;
    const rows = await queue();
    expect(rows.map((r: { reference: string }) => r.reference)).toEqual(
      [1009, 1001, 1004, 1012, 1010, 1002, 1003, 1007, 1008, 1011].map((n) => "PT-" + n),
    );
    expect(rows[0]).toMatchObject({
      urgency: "Late",
      reason: "Follow-up due",
      triggerDate: "2026-12-31",
    });
    expect(rows[7].nextAction).toContain("PT-1008");
    expect(rows[9]).toMatchObject({
      reference: "PT-1011",
      reason: "Needed by",
      triggerDate: "2027-01-14",
    });
    expect((await list(new Request(base + "orders?scope=queue&urgency=Late"))).status).toBe(400);
    expect((await submit("PT-1010", advance)).status).toBe(200);
    const updated = await queue();
    expect(updated[9].reference).toBe("PT-1006");
    expect(updated.some((r: { reference: string }) => r.reference === "PT-1010")).toBe(false);
  });
  it("combines filters while keeping global counts and independent duplicate references", async () => {
    const data = await (await list(new Request(base + "orders?stage=ON_HOLD&urgency=Late"))).json();
    expect(data.orders.map((r: { reference: string }) => r.reference)).toEqual(["PT-1009"]);
    expect(data.counts).toEqual({
      total: 12,
      open: 11,
      late: 4,
      atRisk: 4,
      onTrack: 3,
      onHold: 2,
      delivered: 1,
    });
    for (const [ref, peer] of [
      ["PT-1007", "PT-1008"],
      ["PT-1008", "PT-1007"],
    ]) {
      const result = await (await detail(new Request(base), context(ref))).json();
      expect(result.order.related).toEqual([peer]);
      expect(result.history).toEqual([]);
    }
    await submit("PT-1007", advance);
    expect(
      (await testDb.order.findUniqueOrThrow({ where: { reference: "PT-1008" } })).version,
    ).toBe(0);
    for (const q of [
      "stage=WRONG",
      "stage=",
      "urgency=Soon",
      "stage=ISSUED&stage=RECEIVED",
      "other=1",
    ]) {
      expect((await list(new Request(base + "orders?" + q))).status).toBe(400);
    }
  });
  it("rejects bad inputs at the HTTP boundary with no writes", async () => {
    const bad = [
      null,
      [],
      {},
      { ...advance, actor: " " },
      { ...advance, actor: "x".repeat(81) },
      { ...advance, expectedVersion: -1 },
      { ...advance, expectedVersion: "0" },
      { ...advance, expectedVersion: 0.2 },
      { ...advance, stage: "DELIVERED" },
      { ...advance, stage: "RECEIVED" },
      { ...advance, action: "rewind" },
      { ...advance, reason: "extra" },
      { ...advance, action: "hold", reason: " " },
      { ...advance, action: "hold", reason: "x".repeat(501) },
    ];
    for (const body of bad) expect((await submit("PT-1001", body)).status).toBe(400);
    expect(
      (
        await action(
          new Request(base, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: "{",
          }),
          context("PT-1001"),
        )
      ).status,
    ).toBe(400);
    expect(
      (await action(new Request(base, { method: "POST", body: "{}" }), context("PT-1001"))).status,
    ).toBe(415);
    expect((await submit("PT-9999", advance)).status).toBe(404);
    expect((await detail(new Request(base), context("PT-9999"))).status).toBe(404);
    expect(
      (await testDb.order.findUniqueOrThrow({ where: { reference: "PT-1001" } })).version,
    ).toBe(0);
    expect(await testDb.orderEvent.count()).toBe(0);
  });
  it("rejects actions inconsistent with the persisted state", async () => {
    for (const ref of ["PT-1005", "PT-1009"]) {
      expect((await submit(ref, advance)).status).toBe(409);
      expect((await submit(ref, { ...advance, action: "hold", reason: "Review" })).status).toBe(
        409,
      );
    }
    expect((await submit("PT-1003", { ...advance, action: "resume" })).status).toBe(409);
    await testDb.order.update({ where: { reference: "PT-1004" }, data: { heldFrom: null } });
    expect((await submit("PT-1004", { ...advance, action: "resume" })).status).toBe(409);
    expect(await testDb.orderEvent.count()).toBe(0);
  });
  it("restores held stage, preserves trimmed hold details in history and survives import", async () => {
    expect(
      (await submit("PT-1002", { ...advance, action: "hold", reason: "  Waiting on scan " }))
        .status,
    ).toBe(200);
    expect(
      (await submit("PT-1002", { ...advance, action: "resume", expectedVersion: 1 })).status,
    ).toBe(200);
    await importOrders(testDb, seed);
    const data = await (await detail(new Request(base), context(" pt-1002 "))).json();
    expect(data.order).toMatchObject({
      stage: "DOCS_CHECKED",
      version: 2,
      stageSince: "2027-01-11",
      holdReason: null,
      heldFrom: null,
    });
    expect(data.history).toHaveLength(2);
    expect(data.history[0]).toMatchObject({
      oldStage: "DOCS_CHECKED",
      newStage: "ON_HOLD",
      actor: "Demo Reviewer",
      holdReason: "Waiting on scan",
    });
    expect(data.history[1]).toMatchObject({
      action: "resume",
      heldFrom: "DOCS_CHECKED",
      holdReason: "Waiting on scan",
    });
    expect(data.history[0].timestamp).toMatch(/Z$/);
    expect(await testDb.order.count()).toBe(12);
    expect((await submit("PT-1009", { ...advance, action: "resume" })).status).toBe(200);
    expect(
      await testDb.orderEvent.findFirst({ where: { orderReference: "PT-1009" } }),
    ).toMatchObject({ newStage: "DOCS_CHECKED", holdReason: null });
  });
  it("commits one of two concurrent clicks and rejects a stale retry", async () => {
    const results = await Promise.all([submit("PT-1002", advance), submit("PT-1002", advance)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await submit("PT-1002", advance)).status).toBe(409);
    expect(await testDb.orderEvent.count()).toBe(1);
    expect(await testDb.order.findUnique({ where: { reference: "PT-1002" } })).toMatchObject({
      stage: "SUBMITTED",
      version: 1,
    });
  });
  it("rolls back the order update when the event insert fails", async () => {
    await testDb.$executeRawUnsafe(
      "CREATE TRIGGER fail_event BEFORE INSERT ON OrderEvent BEGIN SELECT RAISE(ABORT, 'test fault'); END",
    );
    try {
      const response = await submit("PT-1002", advance);
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: "The request could not be completed." });
      expect(await testDb.order.findUnique({ where: { reference: "PT-1002" } })).toMatchObject({
        stage: "DOCS_CHECKED",
        version: 0,
      });
      expect(await testDb.orderEvent.count()).toBe(0);
    } finally {
      await testDb.$executeRawUnsafe("DROP TRIGGER fail_event");
    }
  });
  it("imports validated day strings atomically", async () => {
    await expect(
      importOrders(testDb, [order({ reference: "NEW-01" }), order({ neededBy: "2027-02-30" })]),
    ).rejects.toThrow();
    expect(await testDb.order.count()).toBe(12);
  });
});

describe("customer lookup boundary", () => {
  it("normalizes both values and returns precisely the allowlisted keys", async () => {
    const response = await track(
      json({ reference: " pt-1003 ", email: " Mei.Tanaka@example.com " }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({
      reference: "PT-1003",
      service: "Fingerprint",
      progress: "Order received",
      nextStep: "Your documents are awaiting review.",
      estimatedDue: "2027-01-12",
      status: "At risk",
    });
  });
  it("gives identical misses for an unknown reference and another customer's valid email", async () => {
    const a = await track(json({ reference: "PT-0000", email: seed[0].email }));
    const b = await track(json({ reference: "PT-1002", email: seed[0].email }));
    expect([a.status, b.status]).toEqual([404, 404]);
    expect(await a.text()).toBe(await b.text());
    expect((await track(json({ ...seed[0] }))).status).toBe(400);
    expect((await track(json({ reference: "x", email: " " }))).status).toBe(400);
  });
});

const intake = { requestId: crypto.randomUUID(), customerName: "Test Customer", email: " TEST.Customer@example.com ", service: "FINGERPRINT", receivedOn: "2027-01-11", neededBy: "2027-01-13", actor: "Operations" };
it("creates separate concurrent orders and safely replays the same submission", async () => {
  const requests = [intake, intake, { ...intake, requestId: crypto.randomUUID() }];
  const receipts = await Promise.all(requests.map(async body => (await create(json(body))).json()));
  expect(receipts[0]).toEqual(receipts[1]);
  expect(receipts[0].reference).toMatch(/^PT-\d+$/);
  expect(receipts[2].reference).not.toBe(receipts[0].reference);
  expect(await testDb.orderEvent.count()).toBe(2);
  expect((await create(json({ ...intake, customerName: "Different" }))).status).toBe(409);
  const lookup = await track(json({ reference: receipts[0].reference, email: intake.email }));
  expect(await lookup.json()).toMatchObject({ estimatedDue: "2027-01-14", status: "On track" });
});
it.each([{ email: "no" }, { customerName: " " }, { actor: "" }, { service: "OTHER" }, { receivedOn: "2026-02-30" }, { receivedOn: "2027-01-12" }, { neededBy: "2027-01-10" }, { stage: "ISSUED" }])("rejects invalid intake %j", async invalid => {
  expect((await create(json({ ...intake, ...invalid }))).status).toBe(400);
  expect(await testDb.order.count()).toBe(12);
});
it("accepts a weekend receipt and rolls back intake if an audit insert fails", async () => {
  expect((await create(json({ ...intake, receivedOn: "2027-01-09" }))).status).toBe(200);
  await testDb.$executeRawUnsafe("CREATE TRIGGER fail_create BEFORE INSERT ON OrderEvent BEGIN SELECT RAISE(ABORT,'fixture'); END");
  try {
    expect((await create(json({ ...intake, requestId: crypto.randomUUID() }))).status).toBe(500);
    expect(await testDb.order.count()).toBe(13);
  } finally { await testDb.$executeRawUnsafe("DROP TRIGGER fail_create"); }
});

it("protects imports and audits versioned corrections, archive and restoration", async () => {
  const { reference } = await (await create(json(intake))).json();
  const change = (ref: string, action: string, expectedVersion: number, extra = {}) =>
    manage(json({ actor: "Reviewer", action, expectedVersion, ...extra }), context(ref));
  expect((await change("PT-1001", "archive", 0, { reason: "test" })).status).toBe(409);
  const edit = { customerName: "Corrected", email: "new@example.com", neededBy: "2027-01-12" };
  expect((await change(reference, "edit", 0, { ...edit, email: "bad" })).status).toBe(400);
  expect((await change(reference, "edit", 0, edit)).status).toBe(200);
  expect((await change(reference, "edit", 1, edit)).status).toBe(400);
  expect((await change(reference, "archive", 0, { reason: "Old tab" })).status).toBe(409);
  expect((await track(json({ reference, email: intake.email }))).status).toBe(404);
  expect((await track(json({ reference, email: edit.email }))).status).toBe(200);
  expect((await change(reference, "archive", 1, { reason: "Withdrawn" })).status).toBe(200);
  for (const suffix of ["", "?scope=queue"]) {
    const data = await (await list(new Request(base + suffix))).json();
    expect(data.orders.map((r: {reference: string}) => r.reference)).not.toContain(reference);
    expect(data.counts.total).toBe(12);
  }
  expect((await submit(reference, { ...advance, expectedVersion: 2 })).status).toBe(409);
  expect((await track(json({ reference, email: edit.email }))).status).toBe(404);
  const archived = await (await list(new Request(base + "?scope=archived"))).json();
  expect(archived.orders).toHaveLength(1);
  expect((await change(reference, "restore", 2)).status).toBe(200);
  const data = await (await detail(new Request(base), context(reference))).json();
  expect(data.order).toMatchObject({ stage: "RECEIVED", due: "2027-01-14", archivedAt: null, version: 3 });
  expect(data.history.map((e: {action:string}) => e.action)).toEqual(["create","edit","archive","restore"]);
  expect(data.history[1].detail).toContain("2027-01-13 → 2027-01-12");
  expect(data.history[1].detail).not.toContain(edit.email);
});

it("previews the January 14 population without writes or changes to public tracking", async () => {
  const orders = await testDb.order.findMany({ orderBy: { reference:"asc" } });
  const publicInput = { reference:"PT-1003", email:"mei.tanaka@example.com" };
  const baseline = await (await track(json(publicInput))).json();
  const read = async (query = "") => (await list(new Request(base + query))).json();
  const snapshot = await read("?asOf=2027-01-14");
  expect(snapshot).toMatchObject({ businessDate:"2027-01-11", asOf:"2027-01-14", counts:{ total:12, open:11, late:8, atRisk:2, onTrack:1, delivered:1, onHold:2 } });
  expect(snapshot.orders.filter((r: {urgency:string}) => r.urgency === "At risk").map((r: {reference:string}) => r.reference)).toEqual(["PT-1004","PT-1006"]);
  expect((await read()).counts).toMatchObject({late:4,atRisk:4,onTrack:3});
  const request = new Request(base + "?asOf=2027-01-14", { method:"POST", headers:{"content-type":"application/json"}, body:JSON.stringify(advance) });
  expect((await action(request,context("PT-1001"))).status).toBe(400);
  expect(await (await track(json(publicInput))).json()).toEqual(baseline);
  expect(await testDb.order.findMany({orderBy:{reference:"asc"}})).toEqual(orders);
  expect(await testDb.orderEvent.count()).toBe(0);
});

it("rolls back customer corrections and archival if their history cannot be recorded", async () => {
  const { reference } = await (await create(json(intake))).json();
  const original = await testDb.order.findUniqueOrThrow({ where:{reference} });
  await testDb.$executeRawUnsafe("CREATE TRIGGER fail_management BEFORE INSERT ON OrderEvent BEGIN SELECT RAISE(ABORT,'fixture'); END");
  try {
    for (const fields of [
      {action:"edit",customerName:"Other",email:"changed@example.com",neededBy:null},
      {action:"archive",reason:"Withdrawn"},
    ]) {
      const response = await manage(json({...fields,actor:"Reviewer",expectedVersion:0}),context(reference));
      expect(response.status).toBe(500);
      expect(await testDb.order.findUniqueOrThrow({where:{reference}})).toEqual(original);
      expect(await testDb.orderEvent.count({where:{orderReference:reference}})).toBe(1);
    }
  } finally { await testDb.$executeRawUnsafe("DROP TRIGGER fail_management"); }
});

it("keeps practice and assignment orders separate through intake, lookup, workflow and archive", async () => {
  const practice = (request: Request) => {
    request.headers.set("X-PaperTrail-Workspace", "practice");
    return request;
  };
  const register = async (suffix = "") => (await list(practice(new Request(base + suffix)))).json();
  expect((await register()).counts.total).toBe(0);
  expect((await register("?scope=queue")).orders).toEqual([]);
  expect((await detail(practice(new Request(base)), context("PT-1003"))).status).toBe(404);
  expect((await action(practice(json(advance)), context("PT-1003"))).status).toBe(404);
  expect((await track(practice(json({reference:"PT-1003",email:"mei.tanaka@example.com"})))).status).toBe(404);

  const intakeBody = { ...intake, email:"mei.tanaka@example.com", receivedOn:"2027-01-07" };
  const { reference } = await (await create(practice(json(intakeBody)))).json();
  expect((await register()).orders).toMatchObject([{reference,related:[]}]);
  expect((await list(new Request(base)).then(r => r.json())).counts.total).toBe(12);
  expect((await create(json(intakeBody))).status).toBe(409);
  expect((await detail(new Request(base),context(reference))).status).toBe(404);
  expect((await action(practice(json(advance)),context(reference))).status).toBe(200);
  const archive = {actor:"Reviewer",action:"archive",expectedVersion:1,reason:"Complete"};
  expect((await manage(json(archive),context(reference))).status).toBe(404);
  expect((await manage(practice(json(archive)),context(reference))).status).toBe(200);
  expect((await register("?scope=archived")).orders).toMatchObject([{reference}]);
  expect((await register()).counts.total).toBe(0);
});
