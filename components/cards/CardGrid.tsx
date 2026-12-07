"use client";

import type { Card } from "@/lib/study/cards";
import type { CardBrowserController } from "@/hooks/useCardBrowser";
import type { CardBulkActionsController } from "@/hooks/useCardBulkActions";
import type { CardEditingController } from "@/hooks/useCardEditing";
import CardTile from "@/components/cards/CardTile";
import { Button, ConfirmDialog } from "@/components/ui";

type CardGridProps = {
  cards: Card[];
  deckNamesById: Record<string, string>;
  topicNamesById: Record<string, string>;
  browser: CardBrowserController;
  bulk: CardBulkActionsController;
  editing: CardEditingController;
};

export default function CardGrid({
  cards,
  deckNamesById,
  topicNamesById,
  browser,
  bulk,
  editing,
}: CardGridProps) {
  const { rows } = editing;
  const { results } = browser;
  const pendingDeleteId = editing.deletion.pendingCardId;

  return (
    <>
      <ConfirmDialog
        open={pendingDeleteId !== null}
        title="Delete this card?"
        description={
          cards.find((card) => card.id === pendingDeleteId)?.occlusion
            ? "This removes this label from its diagram, with its review history. The diagram's other labels stay. This cannot be undone."
            : "This permanently removes the card from its deck and review queue. This cannot be undone."
        }
        confirmLabel="Delete card"
        busy={pendingDeleteId !== null && rows.isDeleting(pendingDeleteId)}
        onClose={editing.deletion.close}
        onConfirm={() => void editing.deletion.confirm()}
      />

      <div
        id={!results.showingFilteredResults ? "recent-cards-grid" : undefined}
        className="grid auto-rows-fr animate-slide-up touch-pan-y gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        {cards.map((card) => (
          <CardTile
            key={card.id}
            card={card}
            topicNamesById={topicNamesById}
            deckName={deckNamesById[card.deckId]}
            selected={bulk.selection.idSet.has(card.id)}
            deleting={rows.isDeleting(card.id)}
            onSelectClick={(event) => bulk.selection.handleCheckboxClick(card.id, event)}
            onPreview={() => editing.preview.open(card.id)}
            onEdit={() => editing.start(card)}
            onDelete={() => editing.deletion.request(card.id)}
          />
        ))}
      </div>

      {results.hasMore ? (
        <div className="flex justify-center pt-1">
          <Button
            type="button"
            variant="secondary"
            onClick={results.showMore}
            className="w-full sm:w-auto"
          >
            Show {Math.min(50, results.remainingCount)} more
          </Button>
        </div>
      ) : null}
    </>
  );
}
