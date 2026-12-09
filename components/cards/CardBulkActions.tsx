"use client";

import { useMemo } from "react";
import type { Topic } from "@/lib/material/topics";
import type { Card } from "@/lib/study/cards";
import type { Deck } from "@/lib/study/decks";
import type { CardBulkActionsController } from "@/hooks/useCardBulkActions";
import BulkTopicToolbar from "@/components/topics/BulkTopicToolbar";
import { Button, ConfirmDialog } from "@/components/ui";

const NO_TOPIC = "\u0000none";

type CardBulkActionsProps = {
  userId: string;
  /** Every card the page's search and filters match, shown or not. */
  selectableCards: Card[];
  decks: Deck[];
  topics: Topic[];
  onTopicsChange: (topics: Topic[]) => void;
  bulk: CardBulkActionsController;
};

function plural(count: number) {
  return `${count} card${count === 1 ? "" : "s"}`;
}

export default function CardBulkActions({
  userId,
  selectableCards,
  decks,
  topics,
  onTopicsChange,
  bulk,
}: CardBulkActionsProps) {
  const selectedCount = bulk.selection.ids.length;
  const allSelected =
    selectableCards.length > 0 &&
    selectableCards.every((card) => bulk.selection.idSet.has(card.id));

  // The Topics these cards have, with how many each, so a whole Topic can be
  // picked at once.
  const topicChoices = useMemo(() => {
    const counts = new Map<string, number>();
    let withoutTopic = 0;
    for (const card of selectableCards) {
      const topicIds = card.topicIds ?? [];
      if (topicIds.length === 0) withoutTopic += 1;
      for (const topicId of topicIds) {
        counts.set(topicId, (counts.get(topicId) ?? 0) + 1);
      }
    }
    const choices = topics
      .filter((topic) => counts.has(topic.id))
      .map((topic) => ({ id: topic.id, name: topic.name, count: counts.get(topic.id) ?? 0 }))
      .sort((left, right) => left.name.localeCompare(right.name));
    return { choices, withoutTopic };
  }, [selectableCards, topics]);

  if (selectableCards.length === 0 && selectedCount === 0) return null;

  return (
    <>
      <div
        role="toolbar"
        aria-label="Select cards"
        className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-glass-subtle)] p-2"
      >
        <span className="px-1 text-sm text-text-secondary" aria-live="polite">
          {selectedCount > 0 ? `${plural(selectedCount)} selected` : "Select cards to move or delete"}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={allSelected || selectableCards.length === 0 || bulk.actionInFlight}
            onClick={bulk.selection.selectAll}
          >
            Select all {selectableCards.length}
          </Button>
          {topicChoices.choices.length > 0 ? (
            <select
              aria-label="Select the cards in a Topic"
              value=""
              disabled={bulk.actionInFlight}
              onChange={(event) => {
                const value = event.target.value;
                if (value) bulk.selection.selectTopic(value === NO_TOPIC ? null : value);
              }}
              className="app-field min-h-9 max-w-[14rem] rounded-full px-3 text-sm"
            >
              <option value="">Select a Topic…</option>
              {topicChoices.choices.map((choice) => (
                <option key={choice.id} value={choice.id}>
                  {choice.name} ({choice.count})
                </option>
              ))}
              {topicChoices.withoutTopic > 0 ? (
                <option value={NO_TOPIC}>No Topic ({topicChoices.withoutTopic})</option>
              ) : null}
            </select>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={selectedCount === 0 || bulk.actionInFlight}
            onClick={bulk.selection.clear}
          >
            Deselect all
          </Button>
        </div>
      </div>

      <BulkTopicToolbar
        userId={userId}
        selectedCount={selectedCount}
        topicIds={bulk.topics.ids}
        topics={topics}
        maxTopicsToAdd={bulk.topics.capacity}
        disabled={bulk.topics.applying}
        onTopicIdsChange={bulk.topics.setIds}
        onTopicsChange={onTopicsChange}
        onApply={() => void bulk.topics.apply()}
      />

      {selectedCount > 0 ? (
        <div className="grid gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-glass-subtle)] p-3 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-end">
          {decks.length > 0 ? (
            <>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold uppercase tracking-[0.14em] text-text-muted">
                  Move {plural(selectedCount)} to another deck
                </span>
                <select
                  value={bulk.move.deckId}
                  onChange={(event) => bulk.move.setDeckId(event.target.value)}
                  disabled={bulk.actionInFlight}
                  className="app-field min-h-10 w-full rounded-full px-3 text-sm"
                >
                  <option value="">Choose destination deck</option>
                  {decks.map((deck) => (
                    <option key={deck.id} value={deck.id}>
                      {deck.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={!bulk.move.deckId || bulk.actionInFlight}
                onClick={() => void bulk.move.apply()}
              >
                {bulk.move.applying ? "Moving..." : `Move ${plural(selectedCount)}`}
              </Button>
            </>
          ) : (
            <p className="text-sm text-text-secondary md:col-span-2 md:self-center">
              Make another deck to move cards into it.
            </p>
          )}
          <Button
            type="button"
            size="sm"
            variant="danger"
            disabled={bulk.actionInFlight}
            onClick={() => bulk.deletion.setPending(true)}
          >
            {bulk.deletion.applying ? "Deleting..." : "Delete selected"}
          </Button>
        </div>
      ) : null}

      <ConfirmDialog
        open={bulk.deletion.pending}
        title={`Delete ${selectedCount} selected card${
          selectedCount === 1 ? "" : "s"
        }?`}
        description="The selected cards will be permanently removed from their decks and review queues. This cannot be undone."
        confirmLabel="Delete selected"
        busy={bulk.deletion.applying}
        onClose={() => bulk.deletion.setPending(false)}
        onConfirm={() => void bulk.deletion.confirm()}
      />
    </>
  );
}
