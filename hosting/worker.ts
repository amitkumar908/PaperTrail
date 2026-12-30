import { requestWorkspace, type WorkspaceName } from "../lib/workspace";
import { managementChange } from "../lib/management";
import {
  payloadDigest,
  insertOrder,
  insertValues,
  creationEvent,
  creationReceipt,
  confirmCreation,
} from "../lib/create-order";
import { parseCreate } from "../lib/validation";
import type { D1Database } from "@cloudflare/workers-types";
import { deadlineLabel } from "../lib/calendar";
import { customerView } from "../lib/customer";
import { RequestError, transition, type Order } from "../lib/domain";
import { jsonBody, respond } from "../lib/http";
import { orderList } from "../lib/order-list";
import { summarizeOrder } from "../lib/orders";
import { normalizeEmail, normalizeReference, parseAction, parseLookup } from "../lib/validation";
import seed from "../orders.json";

interface Bindings {
  DB: D1Database;
  PAPERTRAIL_EDITOR_KEY?: string;
}

const today = "2027-01-11";
declare const EXPORTED_PAGES: Record<string, string>;

function requireEditor(request: Request, env: Bindings) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin)
    throw new RequestError(403, "Invalid request origin.");
  const key = env.PAPERTRAIL_EDITOR_KEY;
  if (!key || key.length < 32 || request.headers.get("authorization") !== "Bearer " + key)
    throw new RequestError(403, "A valid demo editor key is required.");
}

async function seedDemo(db: D1Database) {
  const insert = db.prepare(`INSERT INTO "Order"
    (reference, customerName, email, service, receivedOn, stage, stageSince, neededBy, heldFrom, holdReason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(reference) DO NOTHING`);
  await db.batch(
    seed.map((row) =>
      insert.bind(
        normalizeReference(row.reference),
        row.customerName,
        normalizeEmail(row.email),
        row.service,
        row.receivedOn,
        row.stage,
        row.stageSince,
        row.neededBy,
        row.heldFrom,
        row.holdReason,
      ),
    ),
  );
  return { references: seed.length };
}

async function details(db: D1Database, reference: string, workspace: WorkspaceName) {
  const [orders, peers, events] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT * FROM "Order" WHERE reference=? AND workspace=?').bind(reference, workspace),
    db
      .prepare(
        `SELECT p.reference FROM "Order" p JOIN "Order" o
      ON p.workspace=o.workspace AND p.email=o.email AND p.service=o.service AND p.receivedOn=o.receivedOn
      WHERE p.archivedAt IS NULL AND o.reference=? AND p.reference<>o.reference ORDER BY p.reference`,
      )
      .bind(reference),
    db
      .prepare(
        `SELECT id, detail, orderReference, actor, action, oldStage, newStage, heldFrom, holdReason,
      strftime('%Y-%m-%dT%H:%M:%fZ', timestamp) AS timestamp FROM OrderEvent
      WHERE orderReference=? ORDER BY id`,
      )
      .bind(reference),
  ]);
  if (!orders.results.length) throw new RequestError(404, "Order not found.");
  const order = summarizeOrder(
    orders.results[0] as unknown as Order,
    today,
    peers.results.map((row) => String(row.reference)),
  );
  return {
    businessDate: today,
    order: { ...order, timing: deadlineLabel(order.stage, order.due, today) },
    history: events.results,
    requiresEditorKey: true,
  };
}

async function mutate(request: Request, db: D1Database, reference: string, workspace: WorkspaceName) {
  const input = parseAction(await jsonBody(request));
  const row = await db
    .prepare('SELECT * FROM "Order" WHERE reference=? AND workspace=?')
    .bind(reference, workspace)
    .first<Order>();
  if (!row) throw new RequestError(404, "Order not found.");
  const conflict = () =>
    new RequestError(409, "This order changed. Refresh its details before trying again.");
  if (row.archivedAt) throw new RequestError(409, "Restore this order before updating it.");
  if (row.version !== input.expectedVersion) throw conflict();
  const next = transition(row, input);
  const hold = input.action === "resume" ? row : next;
  // Both statements match the same old version. D1 commits the batch as one transaction.
  // An intervening winner makes both predicates false; a failed write rolls both back.
  const [, updated] = await db.batch([
    db
      .prepare(
        `INSERT INTO OrderEvent (orderReference, actor, action, oldStage, newStage, heldFrom, holdReason)
      SELECT reference, ?, ?, stage, ?, ?, ? FROM "Order" WHERE reference=? AND version=?`,
      )
      .bind(
        input.actor,
        input.action,
        next.stage,
        hold.heldFrom,
        hold.holdReason,
        reference,
        input.expectedVersion,
      ),
    db
      .prepare(
        `UPDATE "Order" SET stage=?, stageSince=?, heldFrom=?, holdReason=?, version=version+1
      WHERE reference=? AND version=?`,
      )
      .bind(next.stage, today, next.heldFrom, next.holdReason, reference, input.expectedVersion),
  ]);
  if (updated.meta.changes !== 1) throw conflict();
  return { reference, version: input.expectedVersion + 1 };
}

async function api(request: Request, env: Bindings, path: string) {
  const workspace = requestWorkspace(request);
  if (request.method === "GET" && path === "/api/orders")
    return {
      ...(await orderList(
        request,
        today,
        async () =>
          (await env.DB.prepare('SELECT * FROM "Order" WHERE workspace=? ORDER BY reference').bind(workspace).all<Order>()).results,
      )),
      requiresEditorKey: true,
    };
  if (request.method === "POST" && path === "/api/orders") {
    requireEditor(request, env);
    const input = parseCreate(await jsonBody(request), today);
    const digest = await payloadDigest(input);
    const [, , receipt] = await env.DB.batch<{ reference: string; createDigest: string; workspace: WorkspaceName }>([
      env.DB.prepare(insertOrder).bind(...insertValues(input, digest, workspace)),
      env.DB.prepare(creationEvent).bind(input.actor, input.requestId),
      env.DB.prepare(creationReceipt).bind(input.requestId),
    ]);
    return confirmCreation(receipt.results[0], digest, workspace);
  }
  if (request.method === "POST" && path === "/api/track") {
    const input = parseLookup(await jsonBody(request));
    const order = await env.DB.prepare(
      'SELECT * FROM "Order" WHERE archivedAt IS NULL AND reference=? AND email=? AND workspace=?',
    )
      .bind(input.reference, input.email, workspace)
      .first<Order>();
    if (!order) throw new RequestError(404, "No order matches those details.");
    return customerView(order, today);
  }
  if (request.method === "POST" && path === "/api/demo/seed") {
    requireEditor(request, env);
    return seedDemo(env.DB);
  }
  const match = /^\/api\/orders\/([^/]+)(\/actions|\/management)?$/.exec(path);
  if (match) {
    const reference = normalizeReference(decodeURIComponent(match[1]));
    if (!match[2] && request.method === "GET") return details(env.DB, reference, workspace);
    if (match[2] && request.method === "POST") {
      requireEditor(request, env);
      if (match[2] === "/management") {
        const row = await env.DB.prepare('SELECT * FROM "Order" WHERE reference=? AND workspace=?')
          .bind(reference, workspace)
          .first<Order>();
        if (!row) throw new RequestError(404, "Order not found.");
        const { data, detail, actor, action } = managementChange(row, await jsonBody(request));
        const next = { ...row, ...data };
        const [, update] = await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO OrderEvent(orderReference, actor, action, oldStage, newStage, detail)
            SELECT reference, ?, ?, stage, stage, ? FROM "Order" WHERE reference=? AND version=?`,
          ).bind(actor, action, detail, reference, row.version),
          env.DB.prepare(
            `UPDATE "Order" SET customerName=?, email=?, neededBy=?, archivedAt=?, version=version+1
            WHERE reference=? AND version=?`,
          ).bind(
            next.customerName,
            next.email,
            next.neededBy,
            next.archivedAt ?? null,
            reference,
            row.version,
          ),
        ]);
        if (!update.meta.changes)
          throw new RequestError(409, "Another employee updated this order.");
        return { reference, version: row.version + 1 };
      }
      return mutate(request, env.DB, reference, workspace);
    }
  }
  throw new RequestError(404, "Route not found.");
}

const types: Record<string, string> = {
  html: "text/html",
  txt: "text/plain",
  css: "text/css",
  js: "application/javascript",
  json: "application/json",
};

const worker = {
  async fetch(request: Request, env: Bindings): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/api/")) return respond(() => api(request, env, path.replace(/\/$/, "")));
    if (request.method !== "GET" && request.method !== "HEAD")
      return new Response(null, { status: 405 });
    if (path === "/favicon.ico") return new Response(null, { status: 204 });
    const page = path === "/" ? "/index.html" : path.replace(/\/$/, "") + ".html";
    const asset = Object.hasOwn(EXPORTED_PAGES, path) ? path : page;
    const found = Object.hasOwn(EXPORTED_PAGES, asset);
    const body = EXPORTED_PAGES[found ? asset : "/404.html"];
    const ext = found ? asset.split(".").pop()! : "html";
    return new Response(request.method === "HEAD" ? null : body, {
      status: found ? 200 : 404,
      headers: {
        "Content-Type": (types[ext] ?? "text/plain") + "; charset=utf-8",
        "Cache-Control":
          found && asset.startsWith("/_next/static/")
            ? "public, max-age=31536000, immutable"
            : "no-cache",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "same-origin",
      },
    });
  },
};
export default worker;
