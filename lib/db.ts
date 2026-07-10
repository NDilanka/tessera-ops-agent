// Single libSQL client for the whole app.
//
// Local dev needs no account: the default URL is a plain SQLite file (`local.db`)
// created by `npm run seed`. In production, set TURSO_DATABASE_URL (and
// TURSO_AUTH_TOKEN for a hosted Turso database) and the same code talks to Turso
// over the network — libSQL speaks both.
import { createClient, type Client } from "@libsql/client";

/** libSQL connection URL. Falls back to a local SQLite file for zero-config dev. */
export const DB_URL = process.env.TURSO_DATABASE_URL ?? "file:local.db";

/** Auth token — only needed for a hosted Turso database, absent for local files. */
const DB_AUTH_TOKEN = process.env.TURSO_AUTH_TOKEN;

export const db: Client = createClient(
  DB_AUTH_TOKEN ? { url: DB_URL, authToken: DB_AUTH_TOKEN } : { url: DB_URL },
);
