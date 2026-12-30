// Run after a production build in a freshly seeded disposable clone.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || "playwright-core");
const dbPath = relative(realpathSync(tmpdir()), realpathSync("prisma/dev.db"));
assert(
  dbPath && !dbPath.startsWith("..") && !isAbsolute(dbPath),
  "Use a disposable clone in the OS temporary directory.",
);
const screenshots = process.env.PAPERTRAIL_SCREENSHOTS;
if (screenshots) mkdirSync(screenshots, { recursive: true });
let server, browser;
async function start() {
  server = spawn(
    process.execPath,
    [require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", "0"],
    {
      windowsHide: true,
      stdio: ["ignore", "pipe", "inherit"],
      env: { ...process.env, BUSINESS_DATE: "2027-01-11", NO_COLOR: "1" },
    },
  );
  let log = "";
  for await (const chunk of server.stdout.iterator({ destroyOnReturn: false })) {
    log += chunk;
    if (log.includes("Ready in")) break;
  }
  const origin = log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
  assert(origin, "Server startup failed");
  return origin;
}
async function stop() {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const stopped = once(server, "exit");
  server.kill();
  await stopped;
}
try {
  let origin = await start();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const open = (reference) => button(reference).click();
  const close = () => button("Close details").click();
  const list = async () => (await context.request.get(origin + "/api/orders")).json();
  await page.goto(origin + "/demo");
  await button("PT-1001").waitFor();
  assert.deepEqual((await list()).counts, {
    total: 12,
    open: 11,
    late: 4,
    atRisk: 4,
    onTrack: 3,
    onHold: 2,
    delivered: 1,
  });
  for (const width of [320, 375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "Register overflow at " + width,
    );
    if (screenshots && [375, 1440].includes(width))
      await page.screenshot({ path: join(screenshots, "register-" + width + ".png") });
    await button("+ Add order").click();
    const drawer = page.getByRole("dialog", { name: "Add order" });
    assert(
      await drawer.evaluate((el) => el.scrollWidth <= el.clientWidth),
      "Form overflow at " + width,
    );
    if (screenshots && width === 375)
      await page.screenshot({ path: join(screenshots, "intake-375.png") });
    await page.keyboard.press("Escape");
    await drawer.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.activeElement?.classList.contains("add-order"));
    if (width <= 768) {
      await button("Open navigation").click();
      const nav = page.getByRole("dialog", { name: "Workspace navigation" });
      await nav.getByRole("link", { name: "Archived orders" }).waitFor();
      await page.keyboard.press("Escape");
      await nav.waitFor({ state: "hidden" });
    }
  }
  await page.setViewportSize({ width: 1440, height: 960 });
  const queue = await context.newPage();
  await queue.goto(origin + "/demo/morning");
  await queue.getByRole("button", { name: "PT-1009" }).waitFor();
  await page.getByLabel("Business date", { exact: true }).fill("2027-01-14");
  await page.waitForFunction(
    () => document.querySelector("#metric-count-Late")?.textContent === "8",
  );
  await open("PT-1009");
  await page.getByText("Read-only date preview").waitFor();
  assert.equal(await button("Edit order").count(), 0);
  await close();
  await page.reload();
  await button("Exit preview").waitFor();
  assert.equal(await queue.getByRole("button", { name: "Exit preview" }).count(), 0);
  await button("Exit preview").click();
  await page.waitForFunction(
    () => document.querySelector("#metric-count-Late")?.textContent === "4",
  );
  await button("+ Add order").click();
  await page.getByLabel("Customer full name").fill("Test Customer");
  await page.getByLabel("Email address").fill("test.customer@example.com");
  await page.getByLabel("Customer needed-by").fill("2027-01-13");
  await page.getByText(/earlier than the service target/).waitFor();
  await page.getByLabel("Staff member name").fill("Browser reviewer");
  const writes = [];
  page.on("request", (req) => {
    if (req.method() === "POST" && req.url().endsWith("/api/orders")) writes.push(req.url());
  });
  await button("Create order").dblclick();
  await button("View newly created order").click();
  const ref = "PT-1013";
  await page.locator(".detail-tags").getByText("On track").waitFor();
  assert.equal(writes.length, 1);
  assert.deepEqual((await list()).counts, {
    total: 13,
    open: 12,
    late: 4,
    atRisk: 4,
    onTrack: 4,
    onHold: 2,
    delivered: 1,
  });
  await queue.getByRole("button", { name: ref }).waitFor();
  await button("Edit order").click();
  await page.getByLabel("Customer email", { exact: true }).fill("corrected@example.com");
  await page.getByLabel("Staff name").fill("Browser reviewer");
  await button("Confirm changes").click();
  await page
    .getByText(/Customer information updated/, { exact: false })
    .first()
    .waitFor();
  await close();
  await open(ref);
  await button("Archive order").click();
  await page.getByRole("heading", { name: "Archive order " + ref + "?" }).waitFor();
  await button("Cancel").click();
  await button("Archive order").click();
  await page.getByLabel("Archive reason").fill("Customer withdrew");
  await page.getByLabel("Staff name").fill("Browser reviewer");
  await button("Confirm archive").click();
  await page.getByText("Order archived.", { exact: false }).first().waitFor();
  await close();
  await queue.getByRole("button", { name: ref }).waitFor({ state: "hidden" });
  assert.equal((await list()).counts.total, 12);
  await stop();
  origin = await start();
  await page.goto(origin + "/demo/archived");
  await open(ref);
  await page.getByText("corrected@example.com").waitFor();
  assert.equal(await page.locator(".history li").count(), 3);
  await button("Restore order").click();
  await page.getByLabel("Staff name").fill("Browser reviewer");
  await button("Confirm restore").click();
  await page.getByText("Order restored.", { exact: false }).first().waitFor();
  const result = await (await context.request.get(origin + "/api/orders/" + ref)).json();
  assert.equal(result.order.stage, "RECEIVED");
  assert.equal(result.order.due, "2027-01-14");
  assert.deepEqual(
    result.history.map((e) => e.action),
    ["create", "edit", "archive", "restore"],
  );
  await page.goto(origin + "/demo/track");
  await page.getByLabel("Order reference").fill(ref);
  await page.getByLabel("Email address").fill("corrected@example.com");
  await button("Track order").click();
  await page.getByRole("heading", { name: "Order received" }).waitFor();
  for (const width of [320, 375, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      "Tracking overflow at " + width,
    );
  }
  const api = origin + "/api/orders/" + ref;
  const write = async (path, input) => {
    const response = await context.request.post(api + path, { data: { actor: "Layout reviewer", ...input } });
    assert.equal(response.status(), 200);
  };
  await write("/management", { action:"edit", expectedVersion:result.order.version, customerName:"W".repeat(120), email:"corrected@example.com", neededBy:"2027-01-13" });
  await write("/actions", { action:"hold", expectedVersion:result.order.version+1, reason:"W".repeat(500) });
  await page.goto(origin + "/demo");
  await open(ref);
  for (const width of [320,375,768,1024,1440,1920]) {
    await page.setViewportSize({width,height:900});
    assert(await page.locator("dialog.detail").evaluate(el => el.scrollWidth <= el.clientWidth), "Long detail overflow at " + width);
  }
  await close();
  await write("/management", { action:"archive", expectedVersion:result.order.version+2, reason:"Completed disposable acceptance run" });
  assert.deepEqual(errors, []);
  console.log(
    "Passed register and intake at six widths, keyboard focus, mobile navigation, preview, fresh counts, creation double-click, cross-tab queue, edit, archive, restart, restore and tracking.",
  );
} finally {
  await browser?.close();
  await stop();
}
