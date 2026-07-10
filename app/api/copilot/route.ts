// Copilot API route — Vercel AI SDK (`ai` + `@ai-sdk/openai`).
//
// Flow: guards → model call with tools → streamed UI-message response.
// Mutating tools carry `needsApproval: true`, so the SDK pauses on them and the
// client renders an approval card. On approval the SDK runs the tool's execute
// server-side (which writes audit_log as "copilot (approved by operator)"). On
// rejection the tool never runs, so we detect the freshly-denied call on the
// follow-up request and log it as "copilot (rejected by operator)" here.
import { openai } from "@ai-sdk/openai";
import { streamText, convertToModelMessages, stepCountIs, type UIMessage } from "ai";
import { COPILOT_MODEL, MAX_STEPS, SYSTEM_PROMPT } from "@/lib/config";
import { copilotTools, ACTOR_REJECTED } from "@/lib/copilot/tools";
import { recordAudit, toolCallAudited } from "@/lib/audit";
import { runGuards } from "@/lib/guards";

/** Reject oversized conversations before they reach the model (see fix below). */
const MAX_MESSAGES = 40;
const MAX_TOTAL_CHARS = 16_000;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface CopilotRequest {
  messages: UIMessage[];
  turnstileToken?: string;
}

// Pull a best-effort entity id out of a rejected tool call's input for the audit row.
function entityIdOf(input: unknown): string {
  const i = (input ?? {}) as Record<string, unknown>;
  return (
    (i.invoiceId as string) ??
    (i.ticketId as string) ??
    (i.customerId as string) ??
    "-"
  );
}

/** Total character count across every message part, for the input-size guard. */
function totalChars(messages: UIMessage[]): number {
  let n = 0;
  for (const m of messages) {
    for (const part of m.parts ?? []) {
      const p = part as { text?: string };
      n += typeof p.text === "string" ? p.text.length : JSON.stringify(part).length;
    }
  }
  return n;
}

/**
 * Log every mutation the operator just rejected. The client auto-submits after
 * an approval response, so on that request the LAST message is the assistant
 * message carrying the denied tool part — a one-shot moment we can detect
 * without double-logging on later turns.
 */
async function logRejections(messages: UIMessage[]): Promise<void> {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "assistant") return;
  for (const part of last.parts) {
    const p = part as {
      type: string;
      state?: string;
      input?: unknown;
      toolCallId?: string;
      approval?: { approved?: boolean };
    };
    if (!p.type.startsWith("tool-")) continue;
    const denied =
      p.state === "output-denied" ||
      (p.state === "approval-responded" && p.approval?.approved === false);
    if (!denied) continue;
    // Dedupe: the client can re-POST the same denied turn, so skip a rejection
    // already recorded for this tool call.
    if (p.toolCallId && (await toolCallAudited(p.toolCallId, ACTOR_REJECTED))) continue;
    const toolName = p.type.slice("tool-".length);
    await recordAudit({
      actor: ACTOR_REJECTED,
      action: `copilot.rejected.${toolName}`,
      entity: "copilot",
      entityId: entityIdOf(p.input),
      detail: `Operator rejected copilot action ${toolName}(${JSON.stringify(p.input ?? {})}).`,
      toolCallId: p.toolCallId,
    });
  }
}

export async function POST(req: Request) {
  let body: CopilotRequest;
  try {
    body = (await req.json()) as CopilotRequest;
  } catch {
    return Response.json({ error: "bad_request", message: "Invalid JSON body." }, { status: 400 });
  }
  const messages = body?.messages ?? [];

  // Bound input size before any model call: a runaway or crafted conversation
  // shouldn't be sent to the model or run up the bill.
  if (messages.length > MAX_MESSAGES || totalChars(messages) > MAX_TOTAL_CHARS) {
    return Response.json(
      {
        error: "too_large",
        message:
          "This conversation is too long to process. Please start a new chat.",
      },
      { status: 413 },
    );
  }

  // No key yet? Return a friendly notice instead of crashing. (The key doesn't
  // exist in this demo environment; the panel renders `message` as a notice.)
  if (!process.env.OPENAI_API_KEY) {
    return Response.json(
      {
        error: "no_api_key",
        message:
          "The copilot is not configured yet — set OPENAI_API_KEY in .env.local to enable it.",
      },
      { status: 503 },
    );
  }

  // Abuse guards run BEFORE any model call so a flood can't run up the bill.
  const verdict = await runGuards(req, body?.turnstileToken);
  if (!verdict.ok) {
    return Response.json(
      { error: verdict.error, message: verdict.message },
      { status: verdict.status },
    );
  }

  // Record any mutations the operator rejected on this turn.
  await logRejections(messages);

  const result = streamText({
    model: openai(COPILOT_MODEL),
    system: SYSTEM_PROMPT,
    messages: await convertToModelMessages(messages),
    tools: copilotTools,
    stopWhen: stepCountIs(MAX_STEPS),
  });

  return result.toUIMessageStreamResponse();
}
