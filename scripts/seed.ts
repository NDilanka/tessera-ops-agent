// `npm run seed` — reset the local database to the fixed demo dataset.
//
// The actual seed data + logic lives in lib/seed.ts so it can be shared with the
// demo-reset route (app/api/cron/reset/route.ts). This script is a thin CLI
// wrapper around runSeed().
//
// Scripts use RELATIVE imports with `.js` extensions because tsx runs them
// outside the Next.js/tsconfig path resolution.
//
// `./load-env.js` MUST come first: it loads .env.local before lib/seed.js pulls
// in lib/db.ts, which reads TURSO_* from process.env at import time.
import "./load-env.js";
import { DB_URL } from "../lib/db.js";
import { assertSeedTarget } from "./seed-guard.js";
import { runSeed } from "../lib/seed.js";

// .env.local points TURSO_DATABASE_URL at the live public-demo database, and
// runSeed() drops every table. Refuse anything but a local file unless the
// operator opted in by name. DB_URL is what lib/db.ts actually resolved, so the
// guard checks the same string the seed will use, and it runs before runSeed(),
// so nothing is dropped when it refuses.
assertSeedTarget(DB_URL, process.argv.slice(2));

runSeed()
  .then((counts) => {
    console.log("Seed complete:");
    console.log(`  customers:     ${counts.customers}`);
    console.log(`  subscriptions: ${counts.subscriptions}`);
    console.log(`  invoices:      ${counts.invoices}`);
    console.log(`  tickets:       ${counts.tickets}`);
    console.log(`  audit_log:     0`);
    console.log(`  emails:        0`);
    process.exit(0);
  })
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  });
