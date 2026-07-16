# Engineering decisions — Stage 2 (AI copilot)

The load-bearing tradeoffs in retrofitting an AI copilot onto the existing
Tessera dashboard, and where each one would change under real production load.
The theme: this is a portfolio demo of *AI dropped into an existing app*, so the
calls favor a small, legible, surgical diff over `pre-ai` — with clearly marked
seams — not the biggest hammer.

---

## 1. Human-in-the-loop approval for mutations, auto-execute for reads

**Decision.** Read-only tools (`lookupCustomer`, `listOpenItems`) run
automatically. Every mutating tool (`issueRefund`, `extendTrial`, `sendEmail`,
`updateTicketStatus`) is defined with `needsApproval: true`: the model proposes
the call, the operator sees a confirmation card with the exact action + arguments,
and nothing touches the database until they click **Approve**. Approvals and
rejections are both written to `audit_log` with a distinct actor.

**Why.** These actions move money and change customer-visible state. A support
copilot that can silently refund an invoice on a hallucinated id is a liability,
not a feature. Gating mutations behind an explicit human click keeps the model in
an *advisory + drafting* role while a person stays accountable for the write —
and the split audit actor (`approved` vs `rejected by operator`) makes that
accountability legible. Reads are safe and idempotent, so gating them would just
add friction.

**Where the trust actually sits (be honest).** The approval decision rides in the
client-held message history — the operator's approve/reject travels back inside
the conversation the browser POSTs — so this gate is a UI-flow convenience, not a
security boundary: a crafted POST could simply *assert* that a mutating call was
approved and the server would run it. For this unauthenticated demo that's an
acceptable, stated limitation — the same dashboard's manual server actions are
equally open to anyone who can reach the route, so the copilot adds no new trust
assumption. In production I'd persist pending tool calls server-side keyed by
their `toolCallId` (approving looks up and clears that record) or authenticate the
route, so an approval can't be forged by replaying or hand-editing the history.
(Executed calls are already idempotent per `toolCallId` via `audit_log`, which
closes the double-execution race but not the forgery one.)

**When I'd do it differently.** For low-stakes, easily-reversible actions at
higher volume (e.g. tagging a ticket), I'd allow auto-execute with an undo window
and after-the-fact review instead of upfront approval. And I'd make the approval
policy risk-tiered — approval required above a refund-amount threshold, silent
below it — rather than a blanket rule per tool.

---

## 2. Vercel AI SDK, not LangChain (or a hand-rolled tool loop)

**Decision.** The copilot uses the Vercel AI SDK (`ai` + `@ai-sdk/openai`):
`streamText` with zod-typed `tool()` definitions, its native `needsApproval`
tool-approval flow, and `useChat` on the client.

**Why.** The AI SDK gives exactly the primitives this feature needs and little
else: typed tools, a streaming UI-message protocol, and — crucially — a
first-class **tool-approval** mechanism (`needsApproval` → `approval-requested`
part → `addToolApprovalResponse`) that implements the human-in-the-loop card
without me hand-rolling a pause/resume state machine over raw tool calls. It's a
thin, React-native, TypeScript-first layer. LangChain brings a much larger
abstraction surface (chains, agents, memory, its own message types) that would
dominate the diff and obscure the point — this app has five tools and one route,
not an orchestration problem.

**When I'd do it differently.** If the workflow grew into multi-agent routing,
long-running/durable stateful runs, or a big library of reusable retrieval and
tool chains, a heavier framework (LangGraph for stateful graphs, or a durable
workflow engine) would start paying for its weight. At this size it wouldn't.

---

## 3. Turso / libSQL, not Postgres

**Decision.** Stage 2 keeps the stage-1 data layer as-is: libSQL (a local SQLite
file in dev, hosted Turso in prod) through `@libsql/client`. The new `emails`
table and the copilot's writes go through the same `db.execute` + parameterized
SQL the manual UI already used.

**Why.** The whole premise is "AI added to an *existing* app" — swapping the
database while adding the copilot would be an unrelated, risky change that muddies
the `pre-ai` → copilot diff. libSQL is also a genuinely good fit for a demo: zero
infra locally (just a file), a free hosted tier for deploy, and the exact same
code path for both. The copilot reusing the existing queries/parameterized writes
is the point, not the store.

**When I'd do it differently.** For heavier concurrent writes, richer relational
querying, or features like `pgvector` for semantic search over tickets, I'd move
to Postgres (Neon/Supabase). The read/write access is already funnelled through
`lib/queries.ts` and `lib/db.ts`, so that swap is contained to those seams.

---

## 4. In-memory guards + a provider spend cap, not a shared rate-limit service

**Decision.** Abuse protection (`lib/guards.ts`, ported from the sibling
`docs-chat` repo) is a per-IP sliding window plus a global per-UTC-day cap held in
**module-scope memory**, checked before any model call, with optional env-gated
Turnstile. The real hard limit is a spend cap set on the OpenAI key.

**Why.** For a public portfolio demo the failure mode to prevent is "someone loops
a script and runs up the bill." Two cheap, dependency-free in-memory limiters
blunt casual abuse and accidental loops, and blocked requests never increment the
daily counter so the cap can't be exhausted by rejected traffic. The honest,
guaranteed backstop is the provider-side spend cap — it holds no matter how the
in-memory limiters behave — so I don't pretend an in-memory limiter is a security
boundary it isn't.

**When I'd do it differently.** On serverless, module-scope state is per-instance
and resets on cold start, so these limits are best-effort. For real multi-tenant
enforcement I'd move the counters to a shared store (Upstash Redis / Vercel KV)
keyed by IP *and* authenticated user, behind the same `runGuards` signature so the
route doesn't change.

---

## 5. Mock outbox for `sendEmail`, not real delivery

**Decision.** The `sendEmail` tool inserts a row into an `emails` table (the mock
outbox) and writes an audit entry. Nothing is actually delivered.

**Why.** The interesting, demonstrable behavior is the *agent* part — the model
choosing to email the right customer, drafting subject/body, and the operator
approving it — not SMTP. A real provider (Resend, SES, Postmark) would add API
keys, deliverability config, and the risk of the demo emailing real inboxes from
seed data, for zero added insight. Persisting to a table keeps the action real,
inspectable, and reversible by the daily demo reset.

**When I'd do it differently.** In production `sendEmail`'s executor would call a
real provider and record the returned message id — a change isolated to that one
tool. I'd also add idempotency (so an approved-but-retried send doesn't double
email) and template rendering rather than free-form model-written bodies.

---

## 6. Env-gated OpenRouter fallback for the same model

**Decision.** The provider is resolved in one place (`lib/config.ts` →
`copilotModel()`). By default it talks directly to OpenAI with `OPENAI_API_KEY`
(byte-identical to before). If `OPENAI_API_KEY` is absent **and**
`OPENROUTER_API_KEY` is present, it constructs an OpenAI-compatible provider at
`baseURL https://openrouter.ai/api/v1` and requests the same model under
OpenRouter's namespace (`openai/gpt-5-nano`). Call sites gate on
`copilotConfigured()` (either key) instead of `OPENAI_API_KEY` alone.

**Why.** Eval metrics may be measured via OpenRouter serving the same
`gpt-5-nano` model — this lets the eval run against a funded OpenRouter account
without a direct OpenAI key. The **production default remains direct OpenAI**;
the fallback only engages when the OpenAI key is missing.
