// Central copilot config. Kept tiny and legible so the model and its spend knobs
// live in one obvious place — mirrors the sibling docs-chat repo's config style.
import { openai, createOpenAI } from "@ai-sdk/openai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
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

/**
 * Free-tier flash-class model for the Gemini eval path (Google AI Studio).
 * Why the lite `-latest` alias (measured 2026-07-16 on a fresh free key):
 * pinned `gemini-2.5-flash` is refused outright ("no longer available to new
 * users"), and `gemini-flash-latest` resolves to gemini-3.5-flash whose free
 * quota is ~20 requests/DAY — unusable for a 30-case eval. The flash-lite
 * alias has a real free quota (~15 RPM / ~1,000 RPD) and ran 30 routing +
 * 27 retrieval calls the same day without a single 429. Reached through the
 * NATIVE `@ai-sdk/google` provider — NOT an OpenAI-compat baseURL — so the
 * tool-choice measurement isn't contaminated by compat-layer quirks. The eval
 * prints the resolved model id, so published numbers stay labeled with
 * whatever the alias served at measurement time.
 */
export const GEMINI_MODEL = "gemini-flash-lite-latest";

// --- Provider ---------------------------------------------------------------
/**
 * True when the copilot has a usable key — direct OpenAI (default), the Gemini
 * free-tier path, OR the OpenRouter fallback. Call sites gate on this instead of
 * `OPENAI_API_KEY` alone so the alternate paths are actually reachable.
 */
export function copilotConfigured(): boolean {
  return Boolean(
    process.env.OPENAI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.OPENROUTER_API_KEY,
  );
}

/** The resolved provider path, for logging / eval pacing decisions. */
export type CopilotProvider = "openai" | "google" | "openrouter";

/**
 * Resolve the copilot language model plus the concrete model id and provider
 * that were selected. Precedence (first present key wins):
 *
 *   1. `OPENAI_API_KEY`     → direct OpenAI `gpt-5-nano` (production default,
 *      byte-identical to `openai(COPILOT_MODEL)`).
 *   2. `GEMINI_API_KEY`     → native `@ai-sdk/google` `gemini-2.5-flash` on the
 *      AI Studio free tier — lets the eval run at $0. Uses the native provider,
 *      NOT an OpenAI-compat baseURL, so tool-choice isn't skewed by compat quirks.
 *   3. `OPENROUTER_API_KEY` → the same `gpt-5-nano` via OpenRouter's OpenAI-
 *      compatible endpoint (funded account; measures without a direct OpenAI key).
 *      The served model id defaults to `openai/gpt-5-nano` and is overridable
 *      with `OPENROUTER_MODEL` — no code change needed to point at another id.
 *
 * When no key is present, defaults to direct OpenAI — the upstream call then
 * surfaces a clear auth error. Call sites gate on `copilotConfigured()` first.
 */
export function resolveCopilot(): {
  model: LanguageModel;
  modelId: string;
  provider: CopilotProvider;
} {
  if (process.env.OPENAI_API_KEY) {
    return { model: openai(COPILOT_MODEL), modelId: COPILOT_MODEL, provider: "openai" };
  }
  if (process.env.GEMINI_API_KEY) {
    const googleProvider = createGoogleGenerativeAI({
      apiKey: process.env.GEMINI_API_KEY,
    });
    return {
      model: googleProvider(GEMINI_MODEL),
      modelId: GEMINI_MODEL,
      provider: "google",
    };
  }
  if (process.env.OPENROUTER_API_KEY) {
    const openrouter = createOpenAI({
      baseURL: "https://openrouter.ai/api/v1",
      apiKey: process.env.OPENROUTER_API_KEY,
    });
    // Default to the same model the direct-OpenAI path runs; override with
    // OPENROUTER_MODEL to point at any OpenRouter model id without a code change.
    const openrouterModelId = process.env.OPENROUTER_MODEL || `openai/${COPILOT_MODEL}`;
    return {
      model: openrouter(openrouterModelId),
      modelId: openrouterModelId,
      provider: "openrouter",
    };
  }
  return { model: openai(COPILOT_MODEL), modelId: COPILOT_MODEL, provider: "openai" };
}

/**
 * Resolve just the copilot language model. Thin wrapper over `resolveCopilot()`
 * so existing call sites (the API route) stay a one-liner.
 */
export function copilotModel(): LanguageModel {
  return resolveCopilot().model;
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
