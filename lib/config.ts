// Central copilot config. Kept tiny and legible so the model and its spend knobs
// live in one obvious place — mirrors the sibling docs-chat repo's config style.

// --- Model ------------------------------------------------------------------
/**
 * Copilot model: OpenAI's `gpt-5-nano`, the cheapest currently-active OpenAI
 * tier — **$0.05 / $0.40 per million input / output tokens** (verified against
 * the official pricing page https://developers.openai.com/api/docs/pricing and
 * the model page https://developers.openai.com/api/docs/models/gpt-5-nano on
 * 2026-07-10, where it is listed as the "fastest, most cost-efficient version of
 * GPT-5"). Talking through the Vercel AI SDK's `@ai-sdk/openai` provider means
 * swapping models is a **one-line change** here: point COPILOT_MODEL at any other
 * OpenAI model id (e.g. "gpt-5-mini", or a newer tier like "gpt-5.6-luna") and
 * nothing else changes.
 */
export const COPILOT_MODEL = "gpt-5-nano";

/** Cap on agent steps per turn (tool call + continuation loops). */
export const MAX_STEPS = 8;

// --- Abuse guards (see lib/guards.ts) ---------------------------------------
/** Per-IP sliding window: at most this many requests per WINDOW_MS. */
export const PER_IP_LIMIT = 6;
export const WINDOW_MS = 60_000; // 1 minute
/** Global kill-switch: at most this many served requests per UTC day. */
export const DAILY_CAP = 200;

// --- System prompt ----------------------------------------------------------
export const SYSTEM_PROMPT = `You are the Tessera support-operations copilot, an assistant embedded in an internal admin dashboard used by Tessera's support staff.

Tessera is a B2B SaaS. The operator can ask you about customers, subscriptions, invoices and support tickets, and can ask you to take support actions.

Rules:
- You act ONLY through the provided tools. Never invent customer data, invoice amounts, ticket states, or IDs — look them up first.
- Read-only tools (lookupCustomer, listOpenItems) run automatically. Use them freely to gather facts before answering or before proposing an action.
- Mutating tools (issueRefund, extendTrial, sendEmail, updateTicketStatus) require the operator to approve each call in the UI. Call them when asked; the operator sees exactly what will happen and approves or rejects. If a call is rejected, acknowledge it and do not retry the same action unless asked.
- Mutating tools take concrete IDs (invoice ids like INV-1012, customer ids like cus_003, ticket ids like tkt_007). If the operator refers to a customer by name or company, call lookupCustomer first to resolve the id, then propose the action.
- If a request is ambiguous, unsafe, or missing a required detail, ask a brief clarifying question instead of guessing.
- If a tool returns an error result (not found, invalid state), relay it plainly and suggest the next step. Do not pretend it succeeded.
- Be concise. Prefer short, factual answers and tight summaries over prose.`;
