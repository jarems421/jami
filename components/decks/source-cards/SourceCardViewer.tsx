"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import SegmentedChoice from "@/components/decks/source-cards/SegmentedChoice";
import { Button, Input, ProgressBar, StudyText, Textarea } from "@/components/ui";
import { sourceCardLocation } from "@/lib/ai/source-card-review";
import type { VideoCardDraft, VideoCardEvidence } from "@/lib/ai/video-card-jobs";
import { MAX_BACK_LENGTH, MAX_FRONT_LENGTH } from "@/lib/study/cards";

export type SourceCardView = "one" | "all";

type Props = {
  drafts: VideoCardDraft[];
  evidenceById: ReadonlyMap<string, VideoCardEvidence>;
  unit: string;
  newDraftIds: ReadonlySet<string>;
  index: number;
  view: SourceCardView;
  disabled: boolean;
  onIndexChange: (index: number) => void;
  onViewChange: (view: SourceCardView) => void;
  /** Opens one card on its own, from the list of all of them. */
  onOpen: (index: number) => void;
  onEdit: (id: string, field: "front" | "back", value: string) => void;
  onToggle: (id: string) => void;
  onSetAll: (selected: boolean) => void;
};

const SWIPE_DISTANCE = 56;
const VIEW_OPTIONS = [["one", "One by one"], ["all", "All cards"]] as const;

function ChevronIcon({ direction }: { direction: "left" | "right" }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path d={direction === "left" ? "m12 5-5 5 5 5" : "m8 5 5 5-5 5"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" className="h-4 w-4">
      <path d="m5 10.5 3.2 3.2L15 6.8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Tag({ children, tone = "muted" }: { children: string; tone?: "muted" | "accent" }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-2xs font-semibold ${tone === "accent" ? "bg-accent/10 text-accent" : "bg-[var(--color-glass-medium)] text-text-muted"}`}>
      {children}
    </span>
  );
}

function Evidence({ entries }: { entries: VideoCardEvidence[] }) {
  if (!entries.length) return null;
  return (
    <details className="mt-5 border-t border-[var(--color-border)] pt-3">
      <summary className="cursor-pointer text-xs font-medium text-text-muted transition-colors duration-fast hover:text-text-secondary">
        Evidence from the source
      </summary>
      <ul className="mt-3 space-y-2 border-l border-[var(--color-border)] pl-3">
        {entries.map((entry) => (
          <li key={entry.id} className="text-xs leading-relaxed text-text-secondary">{entry.summary}</li>
        ))}
      </ul>
    </details>
  );
}

/**
 * The drafts of a source review: one at a time, swiped or stepped through like
 * a deck, or all at once to pick which to keep. Either way a card is edited in
 * place by hand, and nothing is saved until the student adds the batch.
 */
export default function SourceCardViewer({
  drafts,
  evidenceById,
  unit,
  newDraftIds,
  index,
  view,
  disabled,
  onIndexChange,
  onViewChange,
  onOpen,
  onEdit,
  onToggle,
  onSetAll,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dragX, setDragX] = useState(0);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const selectedCount = drafts.filter((draft) => draft.selected).length;
  const current = drafts[Math.min(index, drafts.length - 1)];
  const position = Math.min(index, drafts.length - 1);

  const go = (next: number) => {
    if (next < 0 || next >= drafts.length) return;
    setEditingId(null);
    onIndexChange(next);
  };

  // Arrow keys step through the cards while focus is anywhere in the viewer
  // except a field being typed in.
  const viewerRef = useRef<HTMLDivElement>(null);
  const count = drafts.length;
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
      const next = event.key === "ArrowLeft" ? position - 1 : event.key === "ArrowRight" ? position + 1 : -1;
      if (next < 0 || next >= count) return;
      setEditingId(null);
      onIndexChange(next);
    };
    viewer.addEventListener("keydown", onKeyDown);
    return () => viewer.removeEventListener("keydown", onKeyDown);
  }, [view, position, count, onIndexChange]);

  // Finger swipes step through the cards; a mouse or pen keeps selecting text.
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "touch" || editingId) return;
    swipe.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipe.current;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) > Math.abs(event.clientY - start.y)) setDragX(dx);
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipe.current;
    swipe.current = null;
    setDragX(0);
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    if (Math.abs(dx) < SWIPE_DISTANCE || Math.abs(dx) < Math.abs(event.clientY - start.y) * 1.5) return;
    go(dx < 0 ? position + 1 : position - 1);
  };

  const evidenceFor = (draft: VideoCardDraft) => draft.evidenceIds
    .map((id) => evidenceById.get(id))
    .filter((entry): entry is VideoCardEvidence => Boolean(entry));

  const viewSwitch = (
    <SegmentedChoice
      label="Show cards"
      options={VIEW_OPTIONS}
      value={view}
      onChange={(next) => { setEditingId(null); onViewChange(next); }}
    />
  );

  if (!current) return null;

  if (view === "all") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {viewSwitch}
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" disabled={disabled || selectedCount === drafts.length} onClick={() => onSetAll(true)}>Keep all</Button>
            <Button size="sm" variant="ghost" disabled={disabled || !selectedCount} onClick={() => onSetAll(false)}>Skip all</Button>
          </div>
        </div>
        <ol className="grid gap-3 sm:grid-cols-2">
          {drafts.map((draft, draftIndex) => {
            const location = sourceCardLocation(draft, evidenceById, unit);
            return (
              <li
                key={draft.id}
                className={`relative flex min-w-0 flex-col rounded-xl border bg-[var(--color-surface-panel)] p-4 shadow-e1 transition duration-fast ${draft.selected ? "border-[var(--color-border)]" : "border-dashed border-[var(--color-border)] opacity-55"}`}
              >
                <div className="flex items-center gap-2 pr-8 text-2xs font-semibold text-text-muted">
                  <span className="tabular-nums">{draftIndex + 1}</span>
                  {location ? <Tag>{location}</Tag> : null}
                  {newDraftIds.has(draft.id) ? <Tag tone="accent">New</Tag> : null}
                </div>
                <input
                  type="checkbox"
                  className="absolute right-4 top-4 h-4 w-4 accent-[var(--color-accent)]"
                  aria-label={`Keep card ${draftIndex + 1}`}
                  checked={draft.selected}
                  disabled={disabled}
                  onChange={() => onToggle(draft.id)}
                />
                <button
                  type="button"
                  className="mt-2 min-w-0 flex-1 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
                  aria-label={`Open card ${draftIndex + 1}`}
                  onClick={() => onOpen(draftIndex)}
                >
                  <StudyText text={draft.front} className="line-clamp-3 text-sm font-medium leading-snug text-text-primary" />
                  <StudyText text={draft.back} className="mt-2 line-clamp-2 text-xs leading-relaxed text-text-muted" />
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  const editing = editingId === current.id;
  const location = sourceCardLocation(current, evidenceById, unit);
  const number = position + 1;
  return (
    <div ref={viewerRef} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {viewSwitch}
        <span className="text-xs tabular-nums text-text-muted" aria-live="polite">
          Card {number} of {drafts.length}
        </span>
      </div>
      <ProgressBar progress={Math.round((number / drafts.length) * 100)} size="sm" />

      <div
        role="group"
        aria-roledescription="card"
        aria-label={`Card ${number}`}
        className={`touch-pan-y select-text rounded-2xl border bg-[var(--color-surface-panel)] p-5 shadow-e2 transition-[opacity,border-color] duration-fast sm:p-7 ${current.selected ? "border-[var(--color-border-strong)]" : "border-dashed border-[var(--color-border)] opacity-60"}`}
        style={dragX ? { transform: `translateX(${dragX * 0.35}px)` } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
      >
        <div className="flex flex-wrap items-center gap-2">
          {location ? <Tag>{location}</Tag> : null}
          {newDraftIds.has(current.id) ? <Tag tone="accent">New</Tag> : null}
          {!current.selected ? <Tag>Skipped</Tag> : null}
          <span className="ml-auto flex gap-1">
            <Button
              size="sm"
              variant={editing ? "secondary" : "ghost"}
              disabled={disabled}
              onClick={() => setEditingId(editing ? null : current.id)}
            >
              {editing ? "Done" : "Edit"}
            </Button>
          </span>
        </div>

        {editing ? (
          <div className="mt-4 space-y-3">
            <Input
              label="Front"
              aria-label={`Card ${number} front`}
              value={current.front}
              maxLength={MAX_FRONT_LENGTH}
              disabled={disabled}
              onChange={(event) => onEdit(current.id, "front", event.target.value)}
            />
            <Textarea
              label="Back"
              aria-label={`Card ${number} back`}
              rows={4}
              value={current.back}
              maxLength={MAX_BACK_LENGTH}
              disabled={disabled}
              onChange={(event) => onEdit(current.id, "back", event.target.value)}
            />
          </div>
        ) : (
          <div className="mt-5">
            <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-text-muted">Front</p>
            <StudyText as="p" text={current.front} className="mt-2 text-lg font-semibold leading-snug text-text-primary sm:text-xl" />
            <div className="my-5 border-t border-[var(--color-border)]" />
            <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-text-muted">Back</p>
            <StudyText as="p" text={current.back} className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-text-secondary sm:text-base" />
          </div>
        )}
        <Evidence entries={evidenceFor(current)} />
      </div>

      <div className="flex items-center justify-between gap-3">
        <Button variant="secondary" size="icon" aria-label="Previous card" disabled={position === 0} onClick={() => go(position - 1)}>
          <ChevronIcon direction="left" />
        </Button>
        <Button
          variant={current.selected ? "secondary" : "ghost"}
          aria-pressed={current.selected}
          disabled={disabled}
          onClick={() => onToggle(current.id)}
        >
          {current.selected ? <><CheckIcon /> Keeping this card</> : "Skipped · keep it"}
        </Button>
        <Button variant="secondary" size="icon" aria-label="Next card" disabled={position + 1 === drafts.length} onClick={() => go(position + 1)}>
          <ChevronIcon direction="right" />
        </Button>
      </div>
    </div>
  );
}
