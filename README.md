# Tessera Ops — Support Admin Dashboard

An internal **support-operations admin dashboard** for *Tessera*, a fictional B2B
workspace SaaS. Operators browse customers, subscriptions, invoices, and support
tickets, take a few manual actions, and see every action recorded in an audit
trail — with an **AI copilot** that can look things up and take the same actions
under human approval.

## Why this repo exists — a two-stage story

This repo is a portfolio demo of **"AI added to an existing product"**, told in
two stages that are legible in the git history:

- **Stage 1 — the app before any AI**, tagged [`pre-ai`](#): a plain, honest CRUD
  admin panel with zero AI code, dependencies, or placeholders.
- **Stage 2 — the AI copilot**, on branch `feat/ai-copilot` (this branch). A
  support copilot is retrofitted onto the *same* app: it reuses the existing data
  layer (`lib/queries.ts`) and audit log, and its mutations flow through the same
  validate → write → `audit_log` pattern the manual UI already used.

**The diff between `pre-ai` and this branch is the whole point.** It's a surgical
retrofit, not a rewrite:

```bash
git diff pre-ai..feat/ai-copilot --stat
```

## Stack

- **Next.js (App Router) + TypeScript** — server components for reads, server
  actions for mutations.
- **Plain CSS** — design tokens and shared utilities in `app/globals.css`,
  component styling in CSS Modules. No Tailwind, no UI libraries.
- **libSQL / SQLite** via [`@libsql/client`](https://github.com/tursodatabase/libsql-client-ts)
  — a local `local.db` file for dev, Turso for production.
- **Zod** — input validation at the mutation boundary (and typed copilot tools).
- **[Vercel AI SDK](https://ai-sdk.dev)** (`ai` + `@ai-sdk/openai`) — the copilot's
  model calls, streaming, and human-in-the-loop tool approval.

## Getting started

```bash
npm install     # install dependencies
npm run seed    # create local.db and load the deterministic demo data
npm run dev     # start the dev server on http://localhost:3000
```

Open <http://localhost:3000> — `/` redirects to `/customers`. The copilot panel
is the **"Copilot"** launcher at the bottom-right of every page.

The dashboard works with **no configuration**. To enable the copilot, add any
one of the supported provider keys (see below). Without one, the copilot panel
shows a friendly "not configured" notice instead of crashing.

```bash
cp .env.example .env.local
# then set OPENAI_API_KEY=sk-...   (or GEMINI_API_KEY, or OPENROUTER_API_KEY)
```

### Copilot provider keys

The copilot resolves its model from the first key present, in this order
(`lib/config.ts → resolveCopilot`):

| Env var              | Provider path                                   | Model served                                        |
| -------------------- | ----------------------------------------------- | --------------------------------------------------- |
| `OPENAI_API_KEY`     | Direct OpenAI (`@ai-sdk/openai`)                | `gpt-5-nano`                                         |
| `GEMINI_API_KEY`     | Native Google (`@ai-sdk/google`), free tier     | `gemini-flash-lite-latest`                           |
| `OPENROUTER_API_KEY` | OpenRouter, OpenAI-compatible endpoint          | `openai/gpt-5-nano` (override with `OPENROUTER_MODEL`) |

The **OpenRouter path** runs the same `gpt-5-nano` route against a single
OpenRouter balance instead of requiring a direct OpenAI key. Set
`OPENROUTER_API_KEY` (and, if desired, `OPENROUTER_MODEL` to serve a different
OpenRouter model id — default `openai/gpt-5-nano`). Existing behavior is
unchanged: when `OPENAI_API_KEY` or `GEMINI_API_KEY` is present it wins per the
order above.

## Stage 2 — the AI copilot

A collapsible right-side panel (mounted in `app/layout.tsx`) available on every
page. Chat with streamed responses and **visible tool-call activity**. Try:

- *"Which enterprise customers have open tickets?"* (read-only, runs immediately)
- *"Refund INV-1004 — duplicate charge"* (mutation → approval card)
- *"Extend cus_008's trial by 14 days"* (mutation → approval card)

### How it works

- **Route:** `app/api/copilot/route.ts` — `streamText` with the model from a
  single config constant (`lib/config.ts → COPILOT_MODEL`, currently
  **`gpt-5-nano`**, OpenAI's cheapest active tier at ~$0.05/$0.40 per million
  input/output tokens). Swapping models is a one-line change there.
- **Tools** (`lib/copilot/tools.ts`, zod-typed):
  - **Read-only, auto-execute:** `lookupCustomer`, `listOpenItems`.
  - **Mutating, human-in-the-loop:** `issueRefund`, `extendTrial`, `sendEmail`
    (mock outbox — see the `emails` table; nothing is actually sent),
    `updateTicketStatus`.
- **Approval loop:** mutating tools are defined with `needsApproval: true`, so the
  AI SDK pauses and streams the pending call to the UI, which renders a
  **confirmation card** showing exactly what will happen. In this demo the
  approval gate lives in the **UI flow** — the approve/reject decision travels in
  the client-held message history — so a mutation isn't run until the operator
  Approves *in that flow*; on **Approve** the server runs the tool and the agent
  loop continues; on **Reject** the tool never runs and the model is told it was
  declined. Every executed mutation writes `audit_log` as
  **`copilot (approved by operator)`**; every rejection as
  **`copilot (rejected by operator)`** — visible on `/audit`. Executed calls are
  idempotent per tool-call id, so a double-approve can't apply twice. This client
  trust is fine for an unauthenticated demo but wouldn't hold under real load —
  see [`DECISIONS.md`](./DECISIONS.md) §1 for how I'd harden it (server-side
  pending calls / route auth).
- **Structured errors:** tool failures (invoice not found, refunding a void
  invoice) return typed `{ ok: false, error, message }` results the model relays —
  they never throw.

### Guards (abuse / spend protection)

`lib/guards.ts` (ported from the sibling `docs-chat` repo) runs **before any model
call**:

- per-IP sliding window (6 requests / minute, with a >1000-entry map sweep),
- a global **200 requests / UTC-day** kill-switch,
- optional, env-gated **Cloudflare Turnstile** (`TURNSTILE_SECRET_KEY` /
  `NEXT_PUBLIC_TURNSTILE_SITE_KEY`).

Blocked requests return `429`/`403` JSON (`{ error, message }`) rendered as a
friendly notice in the panel, and **never** increment the daily counter. These
in-memory limits are per-instance best-effort; the real backstop is a provider
spend cap on the OpenAI key.

### Eval

`scripts/eval-agent.ts` + `data/eval-commands.json` (~30 commands: read-only,
mutating, and "should refuse / clarify" cases). Each command is run against the
model with the same tools (mutations stubbed, never executed); the harness scores
tool-selection accuracy and argument match, prints per-case PASS/FAIL, and exits
non-zero below 80%.

**Measured 2026-07-16** (`npm run eval`, `gemini-flash-lite-latest` via
`@ai-sdk/google`): **overall 30/30 (100%)** — tool-selection 25/25, arg-match
25/25. The same eval scored **36.7%** before the system-prompt fix landed in
PR #3 — the copilot proposed mutations in chat instead of emitting the
approval-gated tool call. The eval caught it; the fix is one prompt line.

**Measured 2026-07-17** (`openai/gpt-5-nano` via OpenRouter): **overall 30/30
(100%)** — tool-selection 25/25, arg-match 25/25, all 5 refuse/clarify cases
held. Two different model families, same score, zero code changes between runs —
the provider really is just an env var.

```bash
npm run eval    # needs OPENAI_API_KEY, GEMINI_API_KEY, or OPENROUTER_API_KEY
```

### Demo reset

`app/api/cron/reset/route.ts` reseeds the database to the fixed dataset (shared
with `npm run seed` via `lib/seed.ts`). It's guarded by `CRON_SECRET`
(`Authorization: Bearer <secret>`) and wired to a **daily** [Vercel
Cron](https://vercel.com/docs/cron-jobs) entry in `vercel.json` (`0 0 * * *`) —
the Hobby plan allows only daily cron; a finer (e.g. hourly) reset is possible on
Pro.

## Database

By default the app uses a local SQLite file (`local.db`, git-ignored), so no
account or network is required for development. The connection lives in
`lib/db.ts`.

For production, set the following and the same code talks to a hosted
[Turso](https://turso.tech) database (free tier) instead:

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
| `/audit`           | The `audit_log`, newest first. Manual **and** copilot actions write here. |

## Data model

`customers`, `subscriptions`, `invoices`, `tickets`, `audit_log`, and `emails`
(the copilot's mock outbox). The schema is defined in `lib/schema.ts` and the
deterministic seed data in `lib/seed.ts`. `audit_log` and `emails` start empty and
are filled by operator / copilot actions at runtime.

## Project scripts

```bash
npm run dev         # dev server
npm run build       # production build
npm run start       # serve the production build
npm run seed        # (re)create and seed the database
npm run eval        # agent tool-selection eval (needs OPENAI_API_KEY)
npm run typecheck   # tsc --noEmit
```

See [`DECISIONS.md`](./DECISIONS.md) for the load-bearing engineering tradeoffs.
