# Tessera Ops — Support Admin Dashboard

An internal **support-operations admin dashboard** for *Tessera*, a fictional B2B
workspace SaaS. Operators browse customers, subscriptions, invoices, and support
tickets, take a few manual actions, and see every action recorded in an audit
trail.

## Why this repo exists

This is the **"existing app" for a two-stage AI-integration demo**. This tag —
`pre-ai` — is the application **before any AI**: a plain, honest CRUD admin panel
with zero AI code, dependencies, or placeholders.

In a **later, separate pull request**, an AI copilot is added on top of this same
app — writing to the existing `audit_log`, reusing the same data layer — to
demonstrate *"AI added to an existing product"* rather than an AI-first greenfield
build. Keeping the two stages as distinct commits/tags makes that story legible in
the git history.

## Stack

- **Next.js (App Router) + TypeScript** — server components for reads, server
  actions for mutations.
- **Plain CSS** — design tokens and shared utilities in `app/globals.css`,
  component styling in CSS Modules. No Tailwind, no UI libraries.
- **libSQL / SQLite** via [`@libsql/client`](https://github.com/tursodatabase/libsql-client-ts)
  — a local `local.db` file for dev, Turso for production.
- **Zod** — input validation at the mutation boundary.

## Getting started

```bash
npm install     # install dependencies
npm run seed    # create local.db and load the deterministic demo data
npm run dev     # start the dev server on http://localhost:3000
```

Open <http://localhost:3000> — `/` redirects to `/customers`.

## Database

By default the app uses a local SQLite file (`local.db`, git-ignored), so no
account or network is required for development. The connection lives in
`lib/db.ts`.

For production, set the following environment variables and the same code talks
to a hosted [Turso](https://turso.tech) database (free tier) instead:

```bash
TURSO_DATABASE_URL=libsql://your-db.turso.io
TURSO_AUTH_TOKEN=your-token
```

Re-run `npm run seed` against any target to (re)create the schema and load the
demo data. **Seeding drops and recreates every table.**

## Pages

| Route              | What it does                                                            |
| ------------------ | ---------------------------------------------------------------------- |
| `/customers`       | Searchable, filterable customer table (by plan / status).              |
| `/customers/[id]`  | Customer detail: their subscriptions, invoices, and tickets.           |
| `/invoices`        | Invoice table with a status filter; mark **refunded** / **void** (with confirm). |
| `/tickets`         | Ticket queue with status / priority filters; change status inline.     |
| `/audit`           | The `audit_log`, newest first. Every manual action writes here.        |

## Data model

`customers`, `subscriptions`, `invoices`, `tickets`, and `audit_log`. The schema
is defined in `lib/schema.ts` and the deterministic seed data in
`scripts/seed.ts`. The `audit_log` starts empty and is filled by operator actions
at runtime.

## Project scripts

```bash
npm run dev         # dev server
npm run build       # production build
npm run start       # serve the production build
npm run seed        # (re)create and seed the database
npm run typecheck   # tsc --noEmit
```
