import { closeSync, openSync } from "node:fs";

// Prisma 6's SQLite migration engine expects the file to exist on this Windows setup.
// Append mode creates an empty file on first run and preserves an existing database.
closeSync(openSync(new URL("../prisma/dev.db", import.meta.url), "a"));
