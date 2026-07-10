// Loads .env.local (and the other Next env files) into process.env for the
// standalone tsx scripts, the same way `next dev` / `next build` load them.
//
// This module is imported FIRST — before any module that reads env at import
// time (notably lib/db.ts, which constructs the libSQL client from
// TURSO_DATABASE_URL / TURSO_AUTH_TOKEN as soon as it is evaluated). ES module
// imports run in source order, so importing this file ahead of lib/seed.js
// guarantees the values are present before db.ts initializes.
// This package is CommonJS (no "type": "module"), so tsx runs the script as CJS
// and the named import resolves against @next/env's module.exports directly.
import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());
