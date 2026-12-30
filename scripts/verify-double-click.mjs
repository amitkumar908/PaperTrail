// Run in a freshly seeded temporary clone after npm run build (see implementation.md).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { realpathSync } from "node:fs";
import { once } from "node:events";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { isAbsolute, relative } from "node:path";
import { DatabaseSync } from "node:sqlite";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const database = realpathSync("prisma/dev.db");
const localPath = relative(realpathSync(tmpdir()), database);
assert(localPath && !localPath.startsWith("..") && !isAbsolute(localPath),
  "Run the test in a disposable clone in the OS temporary directory.");
const db = new DatabaseSync(database, { readOnly: true });
const reference = "PT-1006";
const pending = process.argv.includes("--pending");
const delay = Number(process.env.CLICK_DELAY_MS || 145);
function snapshot() {
  const { stage, version } = db.prepare('SELECT stage, version FROM "Order" WHERE reference = ?').get(reference);
  const events = db.prepare("SELECT oldStage, newStage FROM OrderEvent WHERE orderReference = ? ORDER BY id")
    .all(reference).map(({ oldStage, newStage }) => [oldStage, newStage]);
  return { stage, version, events };
}
const initial = snapshot();
assert.deepEqual(initial, { stage: "SUBMITTED", version: 0, events: [] });
const server = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start",
  "--hostname", "127.0.0.1", "--port", "0"], {
  stdio: ["ignore", "pipe", "inherit"], windowsHide: true,
  env: { ...process.env, BUSINESS_DATE: "2027-01-11", NO_COLOR: "1" },
});
let browser;
try {
  let log = "";
  for await (const chunk of server.stdout.iterator({ destroyOnReturn: false })) {
    log += chunk;
    if (log.includes("Ready in")) break;
  }
  const origin = log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert(origin, "Production startup failed: " + log);
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ baseURL: origin });
  const page = await context.newPage();
  const queue = await context.newPage();
  // Admit PT-1006 to the top ten so the observer can check its stage-specific next action.
  const setup = await context.request.post("/api/orders/PT-1010/actions", {
    data: { action: "advance", expectedVersion: 0, actor: "Queue setup" },
  });
  assert.equal(setup.status(), 200);
  await queue.goto("/demo/morning");
  const queueRow = queue.locator("li").filter({ hasText: reference });
  await queueRow.getByText(/Check the issuing office/).waitFor();
  await page.goto("/demo");
  await page.getByRole("button", { name: reference }).click();
  await page.getByLabel("Staff name").fill("Gesture regression");
  await page.evaluate(() => {
    window.gestureStages = [];
    document.addEventListener("pointerup", () => {
      window.gestureStages.push(document.querySelector(".detail-tags .stage")?.textContent);
    }, true);
  });
  const requests = [];
  page.on("request", (request) => {
    if (request.url().endsWith(reference + "/actions")) requests.push(request);
  });
  let release;
  let intercepted = false;
  if (pending) {
    const gate = new Promise((done) => { release = done; });
    await page.route("**/" + reference + "/actions", async (route) => {
      intercepted = true;
      await gate;
      await route.continue();
    });
  }
  await page.getByRole("button", { name: "Mark as issued" }).dblclick({ delay });
  if (pending) {
    assert(intercepted);
    assert.deepEqual(snapshot(), initial);
    release();
  }
  await page.locator(".history li").first().waitFor();
  const stages = await page.evaluate(() => window.gestureStages);
  const posts = await Promise.all(requests.map(async (request) => ({
    ...request.postDataJSON(), status: (await request.response())?.status(),
  })));
  console.log(JSON.stringify({ initial, delay, pending, stages, posts, final: snapshot() }));
  assert.deepEqual(stages, ["Submitted", pending ? "Submitted" : "Issued"]);
  assert.deepEqual(snapshot(), { stage: "ISSUED", version: 1, events: [["SUBMITTED", "ISSUED"]] });
  assert.deepEqual(posts, [{ actor: "Gesture regression", action: "advance", expectedVersion: 0, status: 200 }]);
  await queueRow.getByText("Confirm the delivery arrangements.").waitFor();
  assert.equal(await queue.locator("#metric-count-Selected-today").innerText(), "10 of 10");
  assert.equal(await page.locator("#metric-count-Open-orders").innerText(), "10");
  await page.reload();
  await page.getByRole("button", { name: reference }).click();
  await page.locator(".detail-tags").getByText("Issued", { exact: true }).waitFor();
  assert.equal(await page.locator(".history li").count(), 1);
  await page.goto("/demo/track");
  await page.getByLabel("Order reference").fill(reference);
  await page.getByLabel("Email address").fill(db.prepare('SELECT email FROM "Order" WHERE reference = ?').get(reference).email);
  await page.getByRole("button", { name: "Track order" }).click();
  await page.getByRole("heading", { name: "Document issued" }).waitFor();
  console.log("Passed gesture, database, queue, dashboard, reload and customer checks.");
} finally {
  await browser?.close();
  db.close();
  if (server.exitCode === null && server.signalCode === null) {
    const stopped = once(server, "exit");
    server.kill();
    await stopped;
  }
}
