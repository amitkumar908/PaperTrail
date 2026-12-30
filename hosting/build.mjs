// Export the existing Next pages. Their API requests run against the D1 Worker.
import { build } from "esbuild";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { join, relative, resolve } from "node:path";

const require = createRequire(import.meta.url);
const root = process.cwd();
const scratch = resolve(root, ".dist");
await mkdir(scratch, { recursive: true });
const frontend = await mkdtemp(join(scratch, "pages-"));
const out = resolve(root, "dist");
try {
  for (const name of ["app", "components", "lib", "package.json", "tsconfig.json"]) {
    await cp(join(root, name), join(frontend, name), {
      recursive: true, filter: (source) => source !== join(root, "app", "api"),
    });
  }
  await writeFile(join(frontend, "next.config.mjs"),
    'export default { output: "export", agentRules: false, devIndicators: false };');
  execFileSync(process.execPath, [require.resolve("next/dist/bin/next"), "build", "--webpack"], {
    cwd: frontend, stdio: "inherit", env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  const pages = {};
  const pagesDir = join(frontend, "out");
  for (const item of await readdir(pagesDir, { recursive: true, withFileTypes: true })) {
    if (!item.isFile()) continue;
    const file = join(item.parentPath, item.name);
    if (!/\.(html|txt|css|js|json)$/.test(file)) throw new Error("Unexpected page asset: " + item.name);
    pages["/" + relative(pagesDir, file).replaceAll("\\", "/")] = await readFile(file, "utf8");
  }
  for (const file of ["/index.html", "/morning.html", "/track.html"])
    if (!pages[file]) throw new Error("Missing exported page: " + file);
  await mkdir(join(out, "server"), { recursive: true });
  await build({ entryPoints: ["hosting/worker.ts"], outfile: join(out, "server/index.js"),
    bundle: true, format: "esm", platform: "browser", target: "es2022", minify: true,
    define: { EXPORTED_PAGES: JSON.stringify(pages) } });
  await mkdir(join(out, ".openai"), { recursive: true });
  await cp(".openai/hosting.json", join(out, ".openai/hosting.json"));
  // Package the same tracked SQLite schema that the local app migrates.
  await mkdir(join(out, "drizzle/meta"), { recursive: true });
  const sql = await readFile("prisma/migrations/20270101000000_initial/migration.sql", "utf8");
  await writeFile(join(out, "drizzle/0000_papertrail.sql"), sql.trim().split(/;\s*(?=-- Create)/)
    .join(";\n--> statement-breakpoint\n"));
  await writeFile(join(out, "drizzle/meta/_journal.json"), JSON.stringify({ version: "7", dialect: "sqlite",
    entries: [{ idx: 0, version: "6", when: 1798588800000, tag: "0000_papertrail", breakpoints: true }] }));
} finally {
  if (resolve(frontend, "..") === scratch) await rm(frontend, { recursive: true, force: true });
}
