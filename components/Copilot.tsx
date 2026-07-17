"use client";

// Collapsible right-side copilot panel, mounted on every dashboard page from
// app/layout.tsx. Streams responses from /api/copilot, shows tool-call activity
// inline, and renders an approval card for mutating tools (issueRefund,
// extendTrial, sendEmail, updateTicketStatus) via the AI SDK's tool-approval
// flow. Guard/no-key errors from the API arrive as JSON { message } and are
// surfaced as a friendly notice.
import { useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  lastAssistantMessageIsCompleteWithApprovalResponses,
} from "ai";
import { Sparkles, X, ArrowUp, Bot, Check, Ban, TriangleAlert } from "lucide-react";
import styles from "./Copilot.module.css";

const SUGGESTIONS = [
  "Which enterprise customers have open tickets?",
  "Refund INV-1004 — duplicate charge",
  "Extend cus_008's trial by 14 days",
  "Look up Fjordly",
];

// Loose shapes for the parts we render — the fully-typed tool union lives in the
// server module (lib/copilot/tools.ts), which can't be imported into a client
// bundle, so we narrow by runtime checks instead.
type ToolPart = {
  type: string;
  toolCallId?: string;
  state?: string;
  input?: Record<string, unknown>;
  output?: unknown;
  errorText?: string;
  approval?: { id: string; approved?: boolean };
};
type TextPart = { type: "text"; text: string };

const MUTATING = new Set([
  "issueRefund",
  "extendTrial",
  "sendEmail",
  "updateTicketStatus",
]);

function toolLabel(name: string): string {
  switch (name) {
    case "lookupCustomer": return "Looking up customer";
    case "listOpenItems": return "Listing open items";
    case "issueRefund": return "Refund invoice";
    case "extendTrial": return "Extend trial";
    case "sendEmail": return "Send email";
    case "updateTicketStatus": return "Update ticket status";
    default: return name;
  }
}

function summarizeInput(input?: Record<string, unknown>): string {
  if (!input) return "";
  return Object.entries(input)
    .map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
    .join(" · ");
}

export function Copilot() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Env-gated Turnstile: only active when a site key is configured at build time.
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const tokenRef = useRef<string | null>(null);
  const [tokenReady, setTokenReady] = useState(!siteKey);

  const { messages, sendMessage, addToolApprovalResponse, status } = useChat({
    transport: new DefaultChatTransport({
      api: "/api/copilot",
      // Turn a guard/no-key JSON error into a thrown Error so onError can show it.
      fetch: async (input, init) => {
        const res = await fetch(input as string, init);
        if (!res.ok) {
          const data = (await res.json().catch(() => null)) as { message?: string } | null;
          throw new Error(data?.message ?? "Something went wrong. Please try again.");
        }
        return res;
      },
      prepareSendMessagesRequest: ({ messages, body }) => ({
        body: { ...body, messages, turnstileToken: tokenRef.current ?? undefined },
      }),
    }),
    // Auto-continue the agent loop once the operator has answered all approvals.
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
    onError: (err) => setNotice(err.message),
  });

  const busy = status === "submitted" || status === "streaming";

  // App-wide accessibility wiring (this panel mounts on every route): make every
  // glass surface opaque when the OS asks to reduce transparency. See USAGE.md.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-transparency: reduce)");
    const apply = () =>
      document.documentElement.classList.toggle("reduce-transparency", mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [messages, open]);

  // Turnstile tokens are single-use. After each send settles (success OR failure)
  // clear the spent token and reset the widget so a fresh one is minted for the
  // next send — otherwise message #2 resends the used token and 403s.
  const wasBusyRef = useRef(false);
  useEffect(() => {
    if (busy) {
      wasBusyRef.current = true;
      return;
    }
    if (!wasBusyRef.current) return; // nothing sent yet
    wasBusyRef.current = false;
    if (!siteKey) return;
    tokenRef.current = null;
    setTokenReady(false);
    const w = window as unknown as { turnstile?: { reset: () => void } };
    if (w.turnstile) {
      try {
        w.turnstile.reset();
      } catch {
        /* widget not mounted yet — the render callback will supply a token */
      }
    }
  }, [busy, siteKey]);

  // Load and render the Turnstile widget when configured.
  useEffect(() => {
    if (!siteKey || !open) return;
    const w = window as unknown as {
      turnstile?: {
        render: (el: string | HTMLElement, opts: Record<string, unknown>) => void;
      };
    };
    let cancelled = false;
    function render() {
      if (cancelled || !w.turnstile) return;
      const el = document.getElementById("cf-turnstile");
      if (el && !el.hasChildNodes()) {
        w.turnstile.render(el, {
          sitekey: siteKey,
          callback: (t: string) => {
            tokenRef.current = t;
            setTokenReady(true);
          },
          "error-callback": () => setTokenReady(false),
          "expired-callback": () => {
            tokenRef.current = null;
            setTokenReady(false);
          },
        });
      }
    }
    if (w.turnstile) {
      render();
    } else if (!document.getElementById("cf-turnstile-script")) {
      const s = document.createElement("script");
      s.id = "cf-turnstile-script";
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
      s.async = true;
      s.onload = render;
      document.head.appendChild(s);
    }
    return () => {
      cancelled = true;
    };
  }, [siteKey, open]);

  // A mutating call on the latest assistant message still awaiting the operator's
  // decision. A new user turn while it's pending would produce a broken model
  // call, so we block sends until it's approved or rejected.
  const pendingApproval = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role !== "assistant") continue;
      return m.parts.some((p) => (p as ToolPart).state === "approval-requested");
    }
    return false;
  })();

  function submit(prompt: string) {
    const trimmed = prompt.trim();
    if (!trimmed || busy || pendingApproval) return;
    setNotice(null);
    if (siteKey && !tokenReady) {
      setNotice("Please complete the verification below before sending.");
      return;
    }
    sendMessage({ text: trimmed });
    setText("");
  }

  return (
    <>
      {!open && (
        <button
          className={styles.launcher}
          onClick={() => setOpen(true)}
          aria-label="Open copilot"
        >
          <Sparkles size={18} strokeWidth={1.8} className={styles.launcherMark} />
          Copilot
        </button>
      )}

      <aside className={open ? `${styles.panel} ${styles.panelOpen}` : styles.panel}>
        <div className={styles.grabber} aria-hidden="true" />
        <header className={styles.header}>
          <div className={styles.title}>
            <span className={styles.mark}>
              <Bot size={18} strokeWidth={1.8} />
            </span>
            <div>
              <strong>Support Copilot</strong>
              <span className={styles.subtitle}>Acts only through approved tools</span>
            </div>
          </div>
          <button className={styles.iconBtn} onClick={() => setOpen(false)} aria-label="Collapse">
            <X size={20} strokeWidth={2} />
          </button>
        </header>

        <div className={styles.messages} ref={scrollRef}>
          {messages.length === 0 && (
            <div className={styles.intro}>
              <p>Ask about customers, invoices, or tickets — or request an action. Mutations need your approval before they run.</p>
              <div className={styles.suggestions}>
                {SUGGESTIONS.map((s) => (
                  <button key={s} className={styles.suggestion} onClick={() => submit(s)}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={m.role === "user" ? styles.userMsg : styles.assistantMsg}>
              {m.parts.map((part, i) => {
                if (part.type === "text") {
                  const tp = part as TextPart;
                  return tp.text ? (
                    <div key={i} className={styles.bubble}>{tp.text}</div>
                  ) : null;
                }
                if (part.type.startsWith("tool-")) {
                  return (
                    <ToolActivity
                      key={i}
                      part={part as ToolPart}
                      onApprove={(id) => addToolApprovalResponse({ id, approved: true })}
                      onReject={(id) => addToolApprovalResponse({ id, approved: false })}
                    />
                  );
                }
                return null;
              })}
            </div>
          ))}

          {busy && (
            <div className={styles.assistantMsg}>
              <div className={styles.typing} role="status" aria-label="Copilot is working">
                <span />
                <span />
                <span />
              </div>
            </div>
          )}
        </div>

        {notice && (
          <div className={styles.notice} role="status">
            {notice}
          </div>
        )}

        {siteKey && (
          <div className={styles.turnstile}>
            <div id="cf-turnstile" />
          </div>
        )}

        {pendingApproval && (
          <div className={styles.notice} role="status">
            Approve or reject the pending action first
          </div>
        )}

        <form
          className={styles.inputRow}
          onSubmit={(e) => {
            e.preventDefault();
            submit(text);
          }}
        >
          <input
            className={styles.input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={pendingApproval ? "Awaiting your approval…" : "Ask the copilot…"}
            disabled={busy || pendingApproval}
          />
          <button
            className={styles.send}
            type="submit"
            disabled={busy || pendingApproval || !text.trim()}
            aria-label="Send message"
          >
            <ArrowUp size={20} strokeWidth={2.4} />
          </button>
        </form>
      </aside>
    </>
  );
}

function ToolActivity({
  part,
  onApprove,
  onReject,
}: {
  part: ToolPart;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
}) {
  const name = part.type.slice("tool-".length);
  const isMutation = MUTATING.has(name);

  // Awaiting operator decision — the confirmation card.
  if (part.state === "approval-requested" && part.approval) {
    const id = part.approval.id;
    return (
      <div className={styles.approval}>
        <div className={styles.approvalHead}>Approve action?</div>
        <div className={styles.approvalTool}>{toolLabel(name)}</div>
        <div className={styles.approvalArgs}>{summarizeInput(part.input)}</div>
        <div className={styles.approvalActions}>
          <button className={styles.reject} onClick={() => onReject(id)}>Reject</button>
          <button className={styles.approve} onClick={() => onApprove(id)}>Approve</button>
        </div>
      </div>
    );
  }

  if (part.state === "approval-responded") {
    return <div className={styles.toolChip}><span className={styles.dot} />{toolLabel(name)} — submitting…</div>;
  }

  if (part.state === "output-denied") {
    return <div className={styles.toolChipDenied}><Ban size={13} strokeWidth={2} />{toolLabel(name)} — rejected</div>;
  }

  if (part.state === "output-error") {
    return <div className={styles.toolChipDenied}><TriangleAlert size={13} strokeWidth={2} />{toolLabel(name)} — {part.errorText ?? "error"}</div>;
  }

  if (part.state === "output-available") {
    const out = part.output as { ok?: boolean; error?: string; message?: string } | undefined;
    if (out && out.ok === false) {
      return <div className={styles.toolChipDenied}><TriangleAlert size={13} strokeWidth={2} />{toolLabel(name)} — {out.message ?? out.error}</div>;
    }
    if (isMutation) {
      return <div className={styles.toolChipDone}><Check size={13} strokeWidth={2.4} />{toolLabel(name)} — done</div>;
    }
    return <div className={styles.toolChip}><span className={styles.dot} />{toolLabel(name)}</div>;
  }

  // input-streaming / input-available — the tool is being called / running.
  return <div className={styles.toolChip}><span className={styles.dotLive} />{toolLabel(name)}…</div>;
}
