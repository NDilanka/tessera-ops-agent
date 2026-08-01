// Start `next dev` against a throwaway sqlite file so a demo can be filmed
// without touching the live public-demo Turso database.
//
//   node scripts/dev-scratch.mjs          port 3210
//   node scripts/dev-scratch.mjs 3300     explicit port
//
// Between takes, reset the data without restarting the server:
//   node scripts/reset-scratch.mjs
//
// The env injection has to happen in THIS process, before Next boots, because
// @next/env refuses to overwrite a key that already exists. See the header of
// reset-scratch.mjs for why lib/db.ts leaves no other way in.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import {
  REPO_ROOT,
  SCRATCH_DB_PATH,
  abort,
  assertLocalDbUrl,
  banner,
  claimScratchEnv,
  seedScratch,
} from "./reset-scratch.mjs";

const DEFAULT_PORT = 3210;

function parsePort(argv) {
  const raw = argv.find((a) => /^\d+$/.test(a)) ?? String(DEFAULT_PORT);
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    abort(`invalid port "${raw}"`, "Pass a port between 1024 and 65535.");
  }
  if (port === 3000) {
    abort(
      "port 3000 is reserved for the normal dev server",
      "Filming on 3000 invites confusing a scratch tab with a production tab.\n" +
        `Use the default (${DEFAULT_PORT}) or pass another port.`,
    );
  }
  return port;
}

const port = parsePort(process.argv.slice(2));

// 1. Claim the database env before anything can import lib/db.ts, and refuse
//    outright if the shell already points at something remote.
claimScratchEnv();

// 2. Seed. Guarded again inside seedScratch(), because runSeed() drops tables.
const { counts, invoice, company } = await seedScratch();

// 3. Clear the Turbopack cache. A stale .next has caused panic + full-reload
//    loops on this machine, which wipes client state mid-take.
const nextDir = path.join(REPO_ROOT, ".next");
const hadNextDir = fs.existsSync(nextDir);
fs.rmSync(nextDir, { recursive: true, force: true });

// 4. Final assertion, re-reading process.env, immediately before the server boots.
const finalUrl = assertLocalDbUrl("launch");

banner([
  "TESSERA OPS AGENT  ::  SCRATCH DATABASE  ::  SAFE TO MUTATE",
  "",
  `DB file : ${SCRATCH_DB_PATH}`,
  `DB url  : ${finalUrl}`,
  `App     : http://localhost:${port}`,
  `Seeded  : ${counts.invoices} invoices, ${invoice} / ${company} ready`,
  `.next   : ${hadNextDir ? "deleted" : "was already absent"}`,
  "",
  "The live Turso database is NOT connected. Approve anything you like.",
  "Reset between takes: node scripts/reset-scratch.mjs",
]);

// 5. Hand off to Next in-process, so the env we set is the env it inherits.
process.chdir(REPO_ROOT);
const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
process.argv = [process.argv[0], nextBin, "dev", "--port", String(port)];
require(nextBin);
