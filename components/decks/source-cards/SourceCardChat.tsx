"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { SendIcon } from "@/components/ai/JamiAssistantIcons";
import { Button, JamiTutorIcon, useAutoGrowTextarea, AUTO_GROW_TEXTAREA_STYLE } from "@/components/ui";
import type { SourceCardThreadMessage } from "@/lib/ai/source-card-review";

type Props = {
  thread: SourceCardThreadMessage[];
  /** Shown inside Jami's working message while the first batch is being made. */
  progress?: ReactNode;
  starters: { label: string; text: string }[];
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  onShowCard: (index: number) => void;
  /** Why the box is closed, or null while the student can ask. */
  closedReason: string | null;
  busy: boolean;
};

function Thinking({ text }: { text: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="ai-waiting-label inline-block">{text}</span>
      <span className="ai-thinking-dots" aria-hidden="true"><span /><span /><span /></span>
    </span>
  );
}

/**
 * Talking to Jami about the drafts: what it made, and asking for more -- a
 * slide it missed, another pass over the file, a kind of card. The drafts on
 * screen and any edits to them stay put while Jami looks.
 */
export default function SourceCardChat({
  thread,
  progress,
  starters,
  value,
  onChange,
  onSend,
  onShowCard,
  closedReason,
  busy,
}: Props) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useAutoGrowTextarea(fieldRef, { value });
  const last = thread[thread.length - 1];
  const lastKey = last ? `${thread.length}:${last.id}:${last.role === "jami" ? last.status : ""}` : "";

  useEffect(() => {
    const list = listRef.current;
    if (lastKey && list) list.scrollTop = list.scrollHeight;
  }, [lastKey]);

  const start = (text: string) => {
    onChange(text);
    requestAnimationFrame(() => {
      const field = fieldRef.current;
      field?.focus();
      field?.setSelectionRange(text.length, text.length);
    });
  };

  return (
    <section aria-label="Chat with Jami" className="flex min-h-0 flex-col rounded-2xl lg:sticky lg:top-4 border border-[var(--color-border)] bg-[var(--color-glass-subtle)] lg:max-h-[min(44rem,calc(100dvh-10rem))]">
      <header className="flex items-center gap-2 border-b border-[var(--color-border)] px-4 py-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-accent/20 bg-accent/10 text-accent">
          <JamiTutorIcon className="size-4" />
        </span>
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-text-primary">Jami</h4>
          <p className="text-2xs text-text-muted">Ask for more cards or another look at the source</p>
        </div>
      </header>

      <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
        {thread.map((message) => message.role === "student" ? (
          <div key={message.id} className="flex justify-end">
            <p className="max-w-[88%] whitespace-pre-wrap rounded-xl rounded-br-md bg-accent px-3.5 py-2.5 text-sm leading-relaxed text-accent-on">
              {message.text}
            </p>
          </div>
        ) : (
          <div key={message.id} className="flex justify-start">
            <div
              role={message.status === "working" ? "status" : undefined}
              className={`max-w-[92%] rounded-xl rounded-bl-md border px-3.5 py-2.5 text-sm leading-relaxed ${message.status === "failed" ? "border-error/35 bg-error-muted text-[var(--color-error-text)]" : "border-[var(--color-border)] bg-[var(--color-surface-panel)] text-text-primary"}`}
            >
              {message.status === "working" ? <Thinking text={message.text} /> : <p>{message.text}</p>}
              {message.notes?.length ? (
                <ul className="mt-2 space-y-1.5">
                  {message.notes.map((note) => (
                    <li key={note} className="rounded-lg border border-warning/30 bg-warning-muted px-2.5 py-1.5 text-xs text-text-secondary">{note}</li>
                  ))}
                </ul>
              ) : null}
              {message.firstNewIndex !== undefined ? (
                <Button className="mt-2" size="sm" variant="secondary" onClick={() => onShowCard(message.firstNewIndex!)}>
                  Show the new cards
                </Button>
              ) : null}
            </div>
          </div>
        ))}
        {progress ? (
          <div className="flex justify-start">
            <div className="w-full max-w-[92%] rounded-xl rounded-bl-md border border-[var(--color-border)] bg-[var(--color-surface-panel)] px-3.5 py-3 text-sm">
              {progress}
            </div>
          </div>
        ) : null}
      </div>

      <div className="border-t border-[var(--color-border)] p-3">
        {closedReason ? (
          <p className="px-1 py-1 text-xs leading-relaxed text-text-muted">{closedReason}</p>
        ) : (
          <>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {starters.map((starter) => (
                <button
                  key={starter.label}
                  type="button"
                  disabled={busy}
                  onClick={() => start(starter.text)}
                  className="app-chip min-h-8 rounded-full px-3 text-xs font-medium transition duration-fast hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {starter.label}
                </button>
              ))}
            </div>
            <form
              className="relative flex items-end gap-2 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-panel)] p-1.5 pl-3.5 shadow-e1 transition duration-fast focus-within:border-accent/55 focus-within:ring-2 focus-within:ring-accent/15"
              onSubmit={(event) => { event.preventDefault(); onSend(); }}
            >
              <label htmlFor="source-card-request" className="sr-only">Ask Jami for more cards</label>
              <textarea
                id="source-card-request"
                ref={fieldRef}
                rows={2}
                maxLength={500}
                value={value}
                disabled={busy}
                placeholder="e.g. You missed the diagram on slide 4"
                style={AUTO_GROW_TEXTAREA_STYLE}
                className="min-h-[3rem] flex-1 bg-transparent py-1.5 text-sm leading-relaxed text-text-primary outline-none placeholder:text-text-muted focus-visible:shadow-none focus-visible:outline-none disabled:cursor-not-allowed"
                onChange={(event) => onChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    onSend();
                  }
                }}
              />
              <button
                type="submit"
                aria-label="Send to Jami"
                disabled={busy || !value.trim()}
                className="inline-grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent text-accent-on transition duration-fast hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:bg-[var(--color-glass-medium)] disabled:text-text-muted"
              >
                <SendIcon />
              </button>
            </form>
            <p className="mt-1.5 px-1 text-2xs text-text-muted">Your edits and picks stay while Jami looks.</p>
          </>
        )}
      </div>
    </section>
  );
}
