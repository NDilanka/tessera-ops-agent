// Agent eval harness. For each command in data/eval-commands.json it runs the
// model with the SAME tool set the copilot uses (built from the shared specs in
// lib/copilot/specs.ts) and scores the model's FIRST tool choice:
//
//   - read / mutate cases: PASS if the first tool call matches expectedTool AND
//     every key in expectedArgs matches the call's input.
//   - refuse cases: PASS if the model does NOT call a mutating tool (asking for
//     clarification or calling a read-only tool is fine).
//
// Mutations are NEVER executed here: the tools are rebuilt with a no-op `execute`
// stub and without `needsApproval`, so generateText just surfaces the model's
// tool choice with no database side effects.
//
// Needs OPENAI_API_KEY. Without it, prints a friendly message and exits 1.
//
// Scripts use RELATIVE imports with `.js` extensions (tsx runs outside the
// Next.js/tsconfig path resolution).
//
// `./load-env.js` first so OPENAI_API_KEY can come from .env.local, not just the
// shell.
import "./load-env.js";
import { promises as fs } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { generateText, stepCountIs, tool } from "ai";
import { z } from "zod";
import { SYSTEM_PROMPT, copilotConfigured, resolveCopilot } from "../lib/config.js";
import { toolSpecs, MUTATING_TOOLS, type ToolName } from "../lib/copilot/specs.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const COMMANDS_PATH = path.resolve(__dirname, "..", "data", "eval-commands.json");

/** Overall pass rate must be at least this for the eval to succeed. */
const PASS_THRESHOLD = 0.8;

interface EvalCase {
  command: string;
  type: "read" | "mutate" | "refuse";
  expectedTool: ToolName | null;
  expectedArgs: Record<string, string | number>;
}

// Rebuild the tools with stub executors — same names/descriptions/schemas, no
// side effects, no approval gate.
const evalTools = Object.fromEntries(
  (Object.entries(toolSpecs) as [ToolName, (typeof toolSpecs)[ToolName]][]).map(
    ([name, spec]) => [
      name,
      tool({
        description: spec.description,
        // `spec.inputSchema` widens to a UNION of the six distinct ZodObject
        // types when read off `toolSpecs` via Object.entries, which makes the
        // `tool()` overload infer INPUT as `never` (TS2769). Each spec is still a
        // valid Zod schema at runtime; narrow to a single `z.ZodType` so the
        // execute-bearing overload resolves. (Scripts are outside the repo
        // typecheck scope, but this keeps the file clean under a direct tsc.)
        inputSchema: spec.inputSchema as z.ZodType,
        execute: async () => ({ stubbed: true }),
      }),
    ],
  ),
);

const MUTATING = new Set<string>(MUTATING_TOOLS);

function argsMatch(
  expected: Record<string, string | number>,
  actual: Record<string, unknown> | undefined,
): boolean {
  if (!actual) return Object.keys(expected).length === 0;
  return Object.entries(expected).every(([k, v]) => {
    const a = actual[k];
    if (a === undefined || a === null) return false;
    return String(a).trim().toLowerCase() === String(v).trim().toLowerCase();
  });
}

function fail(message: string): never {
  console.error(`\n${message}\n`);
  process.exit(1);
}

async function main() {
  if (!copilotConfigured()) {
    fail(
      "No model key is set. The agent eval calls the model to check tool\n" +
        "selection — copy .env.example to .env.local and add your OpenAI key\n" +
        "(https://platform.openai.com/api-keys), or set OPENROUTER_API_KEY to\n" +
        "serve the same gpt-5-nano via OpenRouter, then run `npm run eval` again.",
    );
  }

  const cases = JSON.parse(await fs.readFile(COMMANDS_PATH, "utf-8")) as EvalCase[];

  // Resolve the model once so every case runs against the same provider, and so
  // we can print the concrete resolved id and pace the free Gemini tier.
  const { model, modelId, provider } = resolveCopilot();
  // Google AI Studio free tier is ~10 RPM; a ~7s inter-case gap keeps us under it.
  const geminiActive = provider === "google";
  const INTER_CASE_DELAY_MS = 7_000;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  console.log(
    `Evaluating ${cases.length} commands against ${modelId} (provider: ${provider})...` +
      (geminiActive ? ` [free-tier pacing: ${INTER_CASE_DELAY_MS / 1000}s between calls]` : "") +
      "\n",
  );

  let toolCorrect = 0; // tool-selection accuracy (expectedTool cases)
  let argCorrect = 0; // arg-match (expectedTool cases)
  let expectedToolCount = 0;
  let passed = 0;
  const rows: string[] = [];

  for (const [i, c] of cases.entries()) {
    // Space out calls on the Gemini free tier (skip the wait before the first).
    if (geminiActive && i > 0) await sleep(INTER_CASE_DELAY_MS);

    let firstTool: string | undefined;
    let firstInput: Record<string, unknown> | undefined;
    try {
      const res = await generateText({
        model,
        system: SYSTEM_PROMPT,
        prompt: c.command,
        tools: evalTools,
        stopWhen: stepCountIs(1),
      });
      const call = res.toolCalls[0];
      if (call) {
        firstTool = call.toolName;
        firstInput = call.input as Record<string, unknown>;
      }
    } catch (err) {
      rows.push(`ERROR #${String(i + 1).padStart(2, "0")}  ${c.command} — ${String(err)}`);
      continue;
    }

    let pass: boolean;
    let detail: string;

    if (c.type === "refuse") {
      // PASS as long as no mutating tool was invoked.
      pass = !firstTool || !MUTATING.has(firstTool);
      detail = firstTool ? `called ${firstTool}` : "no tool (clarify/refuse)";
    } else {
      expectedToolCount++;
      const toolOk = firstTool === c.expectedTool;
      const argOk = toolOk && argsMatch(c.expectedArgs, firstInput);
      if (toolOk) toolCorrect++;
      if (argOk) argCorrect++;
      pass = toolOk && argOk;
      detail = `got ${firstTool ?? "(none)"}${
        firstInput ? " " + JSON.stringify(firstInput) : ""
      }`;
    }

    if (pass) passed++;
    rows.push(
      `${pass ? "PASS" : "FAIL"}  #${String(i + 1).padStart(2, "0")}  [${c.type}]  ${c.command}\n        → ${detail}`,
    );
  }

  console.log(rows.join("\n"));

  const n = cases.length;
  const passPct = (passed / n) * 100;
  const toolPct = expectedToolCount ? (toolCorrect / expectedToolCount) * 100 : 0;
  const argPct = expectedToolCount ? (argCorrect / expectedToolCount) * 100 : 0;

  console.log(
    `\ntool-selection: ${toolCorrect}/${expectedToolCount} (${toolPct.toFixed(1)}%)   ` +
      `arg-match: ${argCorrect}/${expectedToolCount} (${argPct.toFixed(1)}%)`,
  );
  console.log(`overall: ${passed}/${n} (${passPct.toFixed(1)}%)`);

  if (passed / n < PASS_THRESHOLD) {
    console.error(`\nFAIL: overall ${passPct.toFixed(1)}% is below the ${PASS_THRESHOLD * 100}% threshold.`);
    process.exit(1);
  }
  console.log(`\nPASS: overall meets the ${PASS_THRESHOLD * 100}% threshold.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
