// Target guard for `npm run seed`.
//
// WHY THIS EXISTS
// scripts/seed.ts loads .env.local deliberately, and .env.local points
// TURSO_DATABASE_URL at the LIVE public-demo Turso database. runSeed() drops and
// recreates every table. So without this file, `npm run seed` is one command
// that silently wipes production, which is a very easy mistake to make when a
// runbook says "reset between takes" and the safe command lives elsewhere.
//
// The rule: a seed may only run against a local `file:` database, unless the
// operator types the opt-in flag in full.
//
// This does NOT reuse assertLocalDbUrl() from scripts/reset-scratch.mjs. That
// guard is stricter in ways that are wrong here: it aborts when
// TURSO_DATABASE_URL is unset (for the plain CLI that is the legitimate
// zero-config `file:local.db` fallback) and when TURSO_AUTH_TOKEN is present
// (which is fine on the opt-in path), and it has no notion of an override. The
// banner shape is deliberately mirrored so both scripts refuse in the same
// visual language.
import { TABLE_NAMES } from "../lib/schema";

/** Deliberately long and unguessable: nobody types this by muscle memory. */
export const OPT_IN_FLAG = "--yes-wipe-production";

/** The exact incantation printed to the operator, and the one that is tested. */
export const OPT_IN_COMMAND = `npm run seed -- ${OPT_IN_FLAG}`;

/** The safe command for demo filming, from scripts/reset-scratch.mjs. */
export const SAFE_ALTERNATIVE = "node scripts/reset-scratch.mjs";

export type SeedTargetVerdict =
  /** Local sqlite file: the ordinary case, no flag needed, nothing to print. */
  | { ok: true; kind: "local"; url: string }
  /** Remote, but the operator opted in explicitly. Warn loudly and proceed. */
  | { ok: true; kind: "override"; url: string; warning: string }
  /** Remote with no opt-in: refuse before a single DROP is issued. */
  | { ok: false; url: string; message: string };

function isLocalFileUrl(url: string): boolean {
  return /^file:/i.test(url);
}

/**
 * Pure decision function: no env reads, no I/O, no exits, so it can be tested
 * directly over every URL / flag combination. The operator-facing header
 * (resolved URL, auth-token presence) is printed by assertSeedTarget().
 *
 * @param url  the URL the seed will actually use, i.e. DB_URL from lib/db.ts
 * @param argv process.argv.slice(2)
 */
export function reviewSeedTarget(
  url: string,
  argv: readonly string[],
): SeedTargetVerdict {
  if (isLocalFileUrl(url)) {
    return { ok: true, kind: "local", url };
  }

  if (argv.includes(OPT_IN_FLAG)) {
    return {
      ok: true,
      kind: "override",
      url,
      warning:
        `${OPT_IN_FLAG} given: seeding a REMOTE database.\n` +
        `Target: ${url}\n` +
        `Every table is about to be dropped and rebuilt. There is no undo.`,
    };
  }

  return {
    ok: false,
    url,
    message:
      "That is not a local file, so it is a hosted database, and on this repo\n" +
      "it is the live public-demo one. Seeding DROPS and recreates every table:\n" +
      `  ${TABLE_NAMES.join(", ")}\n` +
      "All customers, invoices, tickets and audit history would be gone. There\n" +
      "is no undo and no backup.\n" +
      "\n" +
      "If you wanted to reset the demo data for filming, use the scratch\n" +
      "database instead. It never touches production:\n" +
      `  ${SAFE_ALTERNATIVE}\n` +
      "\n" +
      "If you really do intend to wipe and reseed the database above, say so:\n" +
      `  ${OPT_IN_COMMAND}`,
  };
}

/**
 * Enforce the verdict. Called before runSeed() is invoked, so the process is
 * already dead by the time any DROP could be issued (lib/db.ts only constructs
 * a client at import time, it issues no SQL).
 */
export function assertSeedTarget(url: string, argv: readonly string[]): void {
  const verdict = reviewSeedTarget(url, argv);

  if (!verdict.ok) {
    console.error("");
    console.error("############################################################");
    console.error("##  REFUSING TO SEED: target database is not a local file");
    console.error("############################################################");
    console.error(`Resolved database : ${verdict.url}`);
    console.error(
      `Auth token        : ${process.env.TURSO_AUTH_TOKEN ? "set" : "unset"}`,
    );
    console.error("");
    console.error(verdict.message);
    console.error("");
    process.exit(1);
  }

  if (verdict.kind === "override") {
    console.warn("");
    console.warn("############################################################");
    console.warn("##  WARNING: seeding a remote database on purpose");
    console.warn("############################################################");
    console.warn(verdict.warning);
    console.warn("");
  }
}
