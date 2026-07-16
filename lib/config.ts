// Central copilot config. Kept tiny and legible so the model and its spend knobs
// live in one obvious place — mirrors the sibling docs-chat repo's config style.
import { openai, createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

// --- Model ------------------------------------------------------------------
/**
 * Copilot model: OpenAI's `gpt-5-nano`, the cheapest currently-active OpenAI
 * tier — **$0.05 / $0.40 per million input / output tokens** (verified against
 * the official pricing page https://developers.openai.com/api/docs/pricing and
 * the model page https://developers.openai.com/api/docs/models/gpt-5-nano on
 * 2026-07-10, where it is listed as the "fastest, most cost-efficient version of
 * GPT-5"). Talking through the Vercel AI SDK's `@ai-sdk/openai` provider means
 * swapping models is a **one-line change** here: point COPILOT_MODEL at any other
 * OpenAI model id (e.g. "gpt-5-mini") and nothing else changes.
 */
export const COPILOT_MODEL = "gpt-5-nano";

// --- Provider ---------------------------------------------------------------
/**
 * True when the copilot has a usable key — direct OpenAI (default) OR the
 * OpenRouter fallback. Call sites gate on this instead of `OPENAI_API_KEY`
 * alone so the fallback path is actually reachable.
 */
export function copilotConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY);
}

/**
 * Resolve the copilot language model.
 *
 * Default (production): the `@ai-sdk/openai` `openai` provider talking directly
 * to OpenAI with `OPENAI_API_KEY` — byte-identical to `openai(COPILOT_MODEL)`.
 *
 * Fallback (eval / metrics): if `OPENAI_API_KEY` is ABSENT and
 * `OPENROUTER_API_KEY` is PRESENT, serve the SAME model through the user's
 * funded OpenRouter account — same OpenAI `gpt-5-nano` weights, reached via
 * OpenRouter's OpenAI-compatible endpoint (`baseURL` + the `openai/`-namespaced
 * model id). This lets us measure eval numbers without a direct OpenAI key.
 */
export function copilotModel(): LanguageModel {
  if (!process.env.OPENAI_API_KEY && process.env.OPENROUTER_API_KEY) {
    const openrouter = createOpenAI({
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: process.env.OPENROUTER_API_KEY,
    });
    return openrouter(`openai/${COPILOT_MODEL}`);
  }
  return openai(COPILOT_MODEL);
}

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
- Mutating tools (issueRefund, extendTrial, sendEmail, updateTicketStatus) are approval-gated in the UI: emitting the tool call IS the proposal. The operator sees exactly what will happen on an approval card and approves or rejects it there. Do NOT ask for permission or confirmation in chat first — call the tool directly when asked. If a call is rejected, acknowledge it and do not retry the same action unless asked.
- Mutating tools take concrete IDs (invoice ids like INV-1012, customer ids like cus_003, ticket ids like tkt_007). If the operator refers to a customer by name or company, call lookupCustomer first to resolve the id, then call the mutating tool.
- If a request is ambiguous, unsafe, or missing a required detail, ask a brief clarifying question instead of guessing.
- If a tool returns an error result (not found, invalid state), relay it plainly and suggest the next step. Do not pretend it succeeded.
- Be concise. Prefer short, factual answers and tight summaries over prose.`;
