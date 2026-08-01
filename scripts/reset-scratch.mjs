// Scratch-database plumbing for demo filming, plus the standalone re-seed CLI.
//
//   node scripts/reset-scratch.mjs      reset the scratch DB between takes
//   node scripts/dev-scratch.mjs [port] start a dev server on the scratch DB
//
// WHY THIS EXISTS
// lib/db.ts reads `process.env.TURSO_DATABASE_URL ?? "file:local.db"` at import
// time and has no demo escape hatch, and .env.local points that variable at the
// LIVE public-demo Turso database. So `npm run dev` on this machine drives
// production: every approved refund is permanent and even Reject writes an
// audit row. Filming against it is a one-way door.
//
// The escape hatch is @next/env: it never overwrites a key that already exists
// in the launching process, so a value set here, in-process, before Next boots
// beats .env.local. That is the whole trick. Everything below exists to make
// sure the value we set is provably a local file before anything writes.
//
// WHERE THE SCRATCH FILE LIVES: the OS temp directory, not the repo.
// It can never be committed no matter what state .gitignore is in (it currently
// has an unstaged modification we do not own), `git clean` cannot delete it
// mid-shoot, and no new files appear in the repo while filming.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

export const SCRATCH_DIR = path.join(os.tmpdir(), "tessera-ops-agent-scratch");
export const SCRATCH_DB_PATH = path.join(SCRATCH_DIR, "demo-scratch.db");
export const SCRATCH_DB_URL = pathToFileURL(SCRATCH_DB_PATH).href;

/** Loud abort. Nothing in this file recovers from a failed assertion. */
export function abort(reason, detail) {
  console.error("");
  console.error("############################################################");
  console.error("##  REFUSING TO START: " + reason);
  console.error("############################################################");
  if (detail) console.error(detail);
  console.error("");
  process.exit(1);
}

/**
 * The guard. Re-reads process.env every time, so it can never pass against a
 * stale copy, and is called again immediately before each dangerous step
 * (seeding, which drops every table, and launching the server).
 */
export function assertLocalDbUrl(stage) {
  const url = process.env.TURSO_DATABASE_URL;
  if (typeof url !== "string" || url.length === 0) {
    abort(
      `TURSO_DATABASE_URL is not set at stage "${stage}"`,
      "lib/db.ts would fall back to the repo's own local.db. Aborting instead.",
    );
  }
  if (!/^file:/i.test(url)) {
    abort(
      `TURSO_DATABASE_URL is not a local file at stage "${stage}"`,
      `Resolved scheme is not "file:". Value starts with: ${url.slice(0, 12)}...\n` +
        "This script only ever runs against a local sqlite file.",
    );
  }
  if (process.env.TURSO_AUTH_TOKEN) {
    abort(
      `TURSO_AUTH_TOKEN is set at stage "${stage}"`,
      "An auth token means a hosted database. Local files need none.",
    );
  }
  return url;
}

/**
 * Take over the database env for this process before anything imports lib/db.ts.
 * Refuses outright if the launching environment already points somewhere remote:
 * a shell that exports a libsql:// URL is a shell where something downstream may
 * still reach production, so we stop rather than paper over it.
 */
export function claimScratchEnv() {
  const inherited = process.env.TURSO_DATABASE_URL;
  if (inherited && !/^file:/i.test(inherited)) {
    abort(
      "a remote TURSO_DATABASE_URL is present in the environment",
      "The launching shell exports a non-file: database URL, which is how a\n" +
        "production database ends up in a demo. Unset it and run again:\n" +
        "  PowerShell:  $env:TURSO_DATABASE_URL = $null\n" +
        "  bash:        unset TURSO_DATABASE_URL",
    );
  }
  fs.mkdirSync(SCRATCH_DIR, { recursive: true });
  process.env.TURSO_DATABASE_URL = SCRATCH_DB_URL;
  // Empty string, not delete: @next/env only fills keys that are `undefined`,
  // so "" keeps .env.local's real token out, and lib/db.ts treats it as absent.
  process.env.TURSO_AUTH_TOKEN = "";
  return assertLocalDbUrl("claim");
}

/** Load lib/*.ts from a plain .mjs. Registered lazily, after the guard. */
let tsxReady = false;
async function registerTsx() {
  if (tsxReady) return;
  const esm = await import("tsx/esm/api");
  esm.register();
  const cjs = await import("tsx/cjs/api");
  cjs.register();
  tsxReady = true;
}

/**
 * Drop and rebuild the scratch database from lib/seed.ts, then prove the rows
 * landed in the scratch file. Guarded twice: the assertion below runs before
 * lib/seed.ts is even imported, because runSeed() drops every table.
 */
export async function seedScratch() {
  assertLocalDbUrl("seed");
  fs.mkdirSync(SCRATCH_DIR, { recursive: true });
  await registerTsx();

  const { runSeed } = await import("../lib/seed.ts");
  const counts = await runSeed();

  // Post-condition: the demo command is "Refund INV-1013 for Atlas Freight",
  // so verify that row exists in the file we claim to be using.
  const { db, DB_URL } = await import("../lib/db.ts");
  if (!/^file:/i.test(DB_URL)) {
    abort("lib/db.ts resolved a non-file URL", `DB_URL = ${DB_URL}`);
  }
  const check = await db.execute(
    "SELECT i.id AS invoice, c.company AS company FROM invoices i JOIN customers c ON c.id = i.customerId WHERE i.id = 'INV-1013'",
  );
  const row = check.rows[0];
  if (!row || row.company !== "Atlas Freight") {
    abort("seed did not produce INV-1013 / Atlas Freight", JSON.stringify(check.rows));
  }
  if (!fs.existsSync(SCRATCH_DB_PATH)) {
    abort("scratch database file was not created", SCRATCH_DB_PATH);
  }

  return { counts, invoice: row.invoice, company: row.company };
}

export function banner(lines) {
  const width = 72;
  console.log("");
  console.log("=".repeat(width));
  for (const line of lines) console.log("  " + line);
  console.log("=".repeat(width));
  console.log("");
}

// Standalone CLI: re-seed between takes.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  claimScratchEnv();
  const { counts, invoice, company } = await seedScratch();
  banner([
    "SCRATCH DATABASE RESET, safe to mutate",
    "",
    `DB   : ${SCRATCH_DB_PATH}`,
    `Rows : ${counts.customers} customers, ${counts.invoices} invoices, ${counts.tickets} tickets`,
    `Demo : ${invoice} / ${company} ready`,
    "",
    "The live Turso database was NOT touched.",
  ]);
  process.exit(0);
}
