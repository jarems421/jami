"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import type { Card } from "@/lib/study/cards";
import { getDeckHref } from "@/lib/app/routes";
import CardActionsMenu from "@/components/decks/CardActionsMenu";
import CardFaceSummary from "@/components/decks/CardFaceSummary";

/** Topic pills shown on a tile before the rest are counted instead. */
const MAX_VISIBLE_TOPICS = 3;

type CardTileProps = {
  card: Card;
  /** Names of the student's active Topics; archived ones are left off. */
  topicNamesById: Record<string, string>;
  /** The deck to link to, where cards from many decks are listed together. */
  deckName?: string;
  selected: boolean;
  deleting: boolean;
  onSelectClick: (event: MouseEvent<HTMLInputElement>) => void;
  onPreview: () => void;
  onEdit: () => void;
  onDelete: () => void;
};

/**
 * One card in a list of cards: both faces, its Topics, and the deck it sits in
 * where that is not already obvious, so cards can be sorted at a glance without
 * opening each one.
 */
export default function CardTile({
  card,
  topicNamesById,
  deckName,
  selected,
  deleting,
  onSelectClick,
  onPreview,
  onEdit,
  onDelete,
}: CardTileProps) {
  const topicNames = (card.topicIds ?? []).flatMap((topicId) => {
    const name = topicNamesById[topicId];
    return name ? [name] : [];
  });
  const shownTopics = topicNames.slice(0, MAX_VISIBLE_TOPICS);
  const hiddenTopics = topicNames.slice(MAX_VISIBLE_TOPICS);

  return (
    <section
      className={`app-panel min-h-[8.5rem] min-w-0 overflow-visible p-3 transition duration-fast ease-spring has-[details[open]]:z-40 hover:-translate-y-0.5 hover:shadow-shell ${
        selected ? "border-accent/45 ring-2 ring-accent/20" : ""
      }`}
    >
      <div className="flex h-full min-w-0 flex-col gap-3">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <CardFaceSummary
              front={card.front}
              back={card.back}
              frontImage={card.frontImage}
              backImage={card.backImage}
              occlusion={card.occlusion}
              onPreview={onPreview}
            />
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <label
              className="flex h-10 w-8 cursor-pointer items-center justify-center"
              title="Select card"
            >
              <span className="sr-only">Select card</span>
              <input
                type="checkbox"
                aria-label={`Select card: ${card.front.trim() || "image card"}`}
                checked={selected}
                onClick={onSelectClick}
                onChange={() => undefined}
                className="h-[1.1rem] w-[1.1rem] accent-[var(--color-accent)]"
              />
            </label>
            <CardActionsMenu
              deleting={deleting}
              disabled={deleting}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          </div>
        </div>

        <div className="mt-auto flex min-w-0 flex-wrap items-center gap-1.5">
          {topicNames.length > 0 ? (
            <ul aria-label="Topics" className="flex min-w-0 flex-wrap items-center gap-1.5">
              {shownTopics.map((name, index) => (
                <li
                  key={`${index}-${name}`}
                  className="max-w-[12rem] rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-2xs font-medium text-accent"
                >
                  <span className="block truncate">{name}</span>
                </li>
              ))}
              {hiddenTopics.length > 0 ? (
                <li
                  title={hiddenTopics.join(", ")}
                  className="rounded-full border border-accent/30 px-2 py-1 text-2xs font-medium text-accent"
                >
                  <span aria-hidden="true">+{hiddenTopics.length}</span>
                  <span className="sr-only">
                    and {hiddenTopics.join(", ")}
                  </span>
                </li>
              ) : null}
            </ul>
          ) : (
            <span className="px-0.5 py-1 text-2xs text-text-muted">No topic</span>
          )}

          {deckName ? (
            <Link
              href={getDeckHref(card.deckId)}
              aria-label={`Open deck ${deckName}`}
              className="ml-auto inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-glass-subtle)] px-2.5 py-1 text-2xs font-medium text-text-secondary transition duration-fast hover:border-border-strong hover:bg-[var(--color-glass-medium)] hover:text-text-primary"
            >
              <span className="min-w-0 truncate">{deckName}</span>
              <svg
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-3 w-3"
                aria-hidden="true"
              >
                <path d="M3.5 8h9" />
                <path d="m8.5 3 4.5 5-4.5 5" />
              </svg>
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
