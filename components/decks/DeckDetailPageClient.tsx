"use client";

import Link from "next/link";
import {
  type Dispatch,
  type SetStateAction,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useCardBulkActions } from "@/hooks/useCardBulkActions";
import { useCardEditing } from "@/hooks/useCardEditing";
import { useFeedback } from "@/hooks/useFeedback";
import { useParams } from "next/navigation";
import {
  exportCardsToSeparatedText,
  getCardDuplicateKey,
  type Card,
} from "@/lib/study/cards";
import { getCardContentDuplicateCounts } from "@/lib/study/card-quality";
import { mergeSavedDiagramCards } from "@/lib/study/image-occlusion";
import { useUser } from "@/components/providers/UserProvider";
import type { Deck } from "@/lib/study/decks";
import AppPage from "@/components/layout/AppPage";
import CardBulkActions from "@/components/cards/CardBulkActions";
import CardTile from "@/components/cards/CardTile";
import CardCreationPanel from "@/components/decks/CardCreationPanel";
import DeckDiagramsSection from "@/components/decks/diagram/DeckDiagramsSection";
import DiagramMixUpsSection from "@/components/decks/diagram/DiagramMixUpsSection";
import DiagramEditorDialog, {
  type DiagramEditorStart,
} from "@/components/decks/diagram/DiagramEditorDialog";
import CardPreviewDialog from "@/components/decks/CardPreviewDialog";
import CardEditorDialog from "@/components/decks/CardEditorDialog";
import DeckCoverIcon from "@/components/decks/DeckCoverIcon";
import { Button, Card as SurfaceCard, ConfirmDialog, EmptyState, FeedbackBanner, Input, Skeleton } from "@/components/ui";
import { getDeckById, getDecks } from "@/services/study/decks";
import { getCardsForDeck } from "@/services/study/cards";
import { getActiveTopics } from "@/services/study/topics";
import type { Topic } from "@/lib/material/topics";
import { getDeckStudyHref } from "@/lib/app/routes";
import {
  downloadTextFile,
  sanitizeDownloadFileName,
} from "@/lib/app/download";

export default function DeckDetailPageClient() {
  const params = useParams();
  const rawId = params?.id;
  const deckId = Array.isArray(rawId) ? (rawId[0] ?? "") : (rawId ?? "");
  const { user } = useUser();

  const [deck, setDeck] = useState<Deck | null>(null);
  // Every deck, so cards can be moved from this one to another.
  const [decks, setDecks] = useState<Deck[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loadingCards, setLoadingCards] = useState(false);
  const {
    feedback,
    show: handlePanelFeedback,
    success,
    showError,
    clear: clearFeedback,
  } = useFeedback();
  const [diagramStart, setDiagramStart] = useState<DiagramEditorStart | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [bulkTopicResetKey, setBulkTopicResetKey] = useState(0);
  // Editing, previewing and deleting one card at a time, the same way as the
  // Cards page: the editor floats above the page and keeps its own errors.
  const editingFeedback = useMemo(
    () => ({ clear: clearFeedback, showError, success }),
    [clearFeedback, showError, success]
  );
  const editing = useCardEditing({
    cards,
    setCards,
    onCardDeleted: (cardId) =>
      setSelectedCardIds((prev) => prev.filter((selectedId) => selectedId !== cardId)),
    feedback: editingFeedback,
    // A diagram label is edited with its whole diagram.
    onEditDiagram: (card) => setDiagramStart({ kind: "edit", card }),
  });

  useEffect(() => {
    if (!deckId) {
      setDeck(null);
      setCards([]);
      setTopics([]);
      setLoadingCards(false);
      showError("Deck not found.");
      return;
    }

    let cancelled = false;

    void (async () => {
      setLoadingCards(true);
      clearFeedback();

      try {
        const ownedDeck = await getDeckById(user.uid, deckId);
        if (!ownedDeck) {
          if (!cancelled) {
            setDeck(null);
            setCards([]);
            showError("Deck not found.");
          }
          return;
        }

        const [deckCards, nextTopics, allDecks] = await Promise.all([
          getCardsForDeck(user.uid, deckId),
          getActiveTopics(user.uid).catch((error) => {
            console.error("Failed to load Topics for the deck editor.", error);
            showError(
              "Topics are temporarily unavailable. The deck and its cards are still shown."
            );
            return [];
          }),
          // Only needed to move cards out, so a failure leaves nowhere to move to.
          getDecks(user.uid).catch((error) => {
            console.error("Failed to load decks to move cards into.", error);
            return [ownedDeck];
          }),
        ]);

        if (cancelled) {
          return;
        }

        const nextCards = [...deckCards];
        nextCards.sort((left, right) => right.createdAt - left.createdAt);

        setDeck(ownedDeck);
        setDecks(allDecks);
        setCards(nextCards);
        setTopics(nextTopics);
      } catch (error) {
        console.error(error);
        if (!cancelled) {
          setDeck(null);
          setCards([]);
          setTopics([]);
          showError("Failed to load cards.");
        }
      } finally {
        if (!cancelled) {
          setLoadingCards(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [clearFeedback, deckId, showError, user.uid]);

  const addCreatedCardsToList = (createdCards: Card[]) => {
    if (createdCards.length === 0) {
      return;
    }

    setCards((prev) => {
      const existingIds = new Set(prev.map((card) => card.id));
      const freshCards = createdCards.filter((card) => !existingIds.has(card.id));
      return [...freshCards, ...prev];
    });
  };

  const handleCardsCreated = (
    createdCards: Card[],
    meta: { selectCreated: boolean }
  ) => {
    addCreatedCardsToList(createdCards);

    if (meta.selectCreated) {
      setSelectedCardIds(createdCards.map((card) => card.id));
      setBulkTopicResetKey((current) => current + 1);
    }
  };

  const handleExportCards = (format: "tsv" | "csv") => {
    if (!deck || cards.length === 0) {
      showError("Add cards before exporting this deck.");
      return;
    }

    // A diagram label is a box on a picture, which a text file cannot carry.
    const textCards = cards.filter((card) => !card.occlusion);
    const diagramCount = cards.length - textCards.length;
    if (textCards.length === 0) {
      showError("Diagram cards stay in Jami: their pictures cannot go in a text file.");
      return;
    }
    const sortedCards = [...textCards].sort((left, right) => left.createdAt - right.createdAt);
    const text = exportCardsToSeparatedText(sortedCards, format);
    const extension = format === "csv" ? "csv" : "tsv";
    downloadTextFile(
      `${sanitizeDownloadFileName(deck.name, "flashcards")}-flashcards.${extension}`,
      text,
      format === "csv" ? "text/csv;charset=utf-8" : "text/tab-separated-values;charset=utf-8"
    );
    success(
      diagramCount > 0
        ? `Downloaded ${textCards.length} cards. ${diagramCount} diagram card${diagramCount === 1 ? "" : "s"} stay in Jami, since their pictures cannot go in a text file.`
        : `Downloaded ${textCards.length} cards.`
    );
  };

  const deckTopicCount = new Set(cards.flatMap((card) => card.topicIds ?? [])).size;
  const topicsById = useMemo(() => new Map(topics.map((topic) => [topic.id, topic])), [topics]);
  const filteredCards = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) {
      return cards;
    }

    return cards.filter(
      (card) =>
        card.front.toLowerCase().includes(term) ||
        card.back.toLowerCase().includes(term) ||
        (card.topicIds ?? []).some((topicId) =>
          topicsById.get(topicId)?.name.toLowerCase().includes(term)
        )
    );
  }, [cards, searchTerm, topicsById]);
  const visibleCardIds = useMemo(() => filteredCards.map((card) => card.id), [filteredCards]);
  // A card moved to another deck leaves this page.
  const setCardsInThisDeck = useCallback<Dispatch<SetStateAction<Card[]>>>(
    (action) =>
      setCards((current) =>
        (typeof action === "function" ? action(current) : action).filter(
          (card) => card.deckId === deckId
        )
      ),
    [deckId]
  );
  const bulk = useCardBulkActions({
    cards,
    setCards: setCardsInThisDeck,
    visibleCardIds,
    selectableCards: filteredCards,
    selectedCardIds,
    setSelectedCardIds,
    topicSelectionResetKey: bulkTopicResetKey,
    feedback: editingFeedback,
  });
  const otherDecks = useMemo(
    () => decks.filter((candidate) => candidate.id !== deckId),
    [deckId, decks]
  );
  const duplicateCounts = useMemo(() => getCardContentDuplicateCounts(cards), [cards]);
  const previewCard = editing.preview.card;
  const editingCard = editing.card;
  const pendingDeleteId = editing.deletion.pendingCardId;
  const topicNamesById = useMemo(
    () => Object.fromEntries(topics.map((topic) => [topic.id, topic.name])),
    [topics]
  );

  return (
    <AppPage
      title={deck?.name ?? "Deck"}
      backHref="/dashboard/decks"
      backLabel="Decks"
      width="2xl"
      contentClassName="space-y-4 sm:space-y-6"
    >
      {feedback ? (
        <FeedbackBanner type={feedback.type} message={feedback.message} onDismiss={() => clearFeedback()} />
      ) : null}
      <ConfirmDialog
        open={pendingDeleteId !== null}
        title="Delete this card?"
        description={
          cards.find((card) => card.id === pendingDeleteId)?.occlusion
            ? "This removes this label from its diagram, with its review history. The diagram's other labels stay. This cannot be undone."
            : "This permanently removes the card from this deck and its review queue. This cannot be undone."
        }
        confirmLabel="Delete card"
        busy={pendingDeleteId !== null && editing.rows.isDeleting(pendingDeleteId)}
        onClose={editing.deletion.close}
        onConfirm={() => void editing.deletion.confirm()}
      />

      {deck ? (
        <>
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-text-muted">
            <Link href="/dashboard/decks" className="font-medium transition hover:text-text-primary">
              Decks
            </Link>
            <span aria-hidden="true">/</span>
            <span className="truncate text-text-secondary">{deck.name}</span>
          </nav>
          <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1.12fr)_320px]">
            <SurfaceCard padding="lg">
              <div className="text-xs font-semibold uppercase tracking-[0.22em] text-text-muted">
                Deck
              </div>
              <div className="mt-3 flex items-center gap-4">
                <DeckCoverIcon colorPreset={deck.colorPreset} iconPreset={deck.iconPreset} className="h-16 w-16" />
                <h1 className="min-w-0 truncate text-2xl font-medium tracking-tight sm:text-3xl">
                  {deck.name}
                </h1>
              </div>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-text-secondary sm:text-base">
                Open cards, tighten wording, and keep this topic ready to study.
              </p>
              <div className="mt-6 flex flex-wrap gap-3 sm:mt-8">
                <Link
                  href={getDeckStudyHref(deck.id)}
                  className="inline-flex min-h-[3rem] items-center justify-center rounded-2xl bg-accent px-5 py-3 text-sm font-semibold text-[var(--color-text-inverse)] shadow-accent transition duration-fast ease-spring hover:-translate-y-[1px] hover:bg-accent-hover hover:shadow-accent"
                >
                  Study this deck
                </Link>
                <Link
                  href="/dashboard/decks"
                  className="inline-flex min-h-[3rem] items-center justify-center rounded-2xl border border-border bg-[var(--color-glass-subtle)] px-5 py-3 text-sm font-medium text-text-primary transition duration-fast hover:border-border-strong hover:bg-[var(--color-glass-strong,var(--color-glass-subtle))]"
                >
                  Back to decks
                </Link>
              </div>
            </SurfaceCard>

            <SurfaceCard tone="warm" padding="md">
              <div className="text-xs font-semibold uppercase tracking-[0.22em] text-text-muted">
                At a glance
              </div>
              <div className="mt-4 grid gap-4">
                <div>
                  <div className="text-xs text-text-muted">Cards</div>
                  <div className="mt-1 text-2xl font-medium sm:text-3xl">{cards.length}</div>
                </div>
                <div>
                  <div className="text-xs text-text-muted">Topics</div>
                  <div className="mt-1 text-2xl font-medium sm:text-3xl">{deckTopicCount}</div>
                </div>
              </div>
              <details className="group/export mt-5">
                <summary
                  aria-disabled={cards.length === 0}
                  className={`app-button-secondary inline-flex min-h-[2.75rem] min-w-[7.5rem] list-none items-center justify-center rounded-2xl px-5 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden ${
                    cards.length === 0
                      ? "pointer-events-none opacity-60"
                      : "cursor-pointer"
                  }`}
                >
                  Export
                </summary>
                <div className="mt-2 grid gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-glass-subtle)] p-1.5 text-left">
                  <button
                    type="button"
                    className="rounded-lg px-3 py-2 text-left transition hover:bg-[var(--color-glass-subtle)]"
                    onClick={(event) => {
                      event.currentTarget.closest("details")?.removeAttribute("open");
                      handleExportCards("tsv");
                    }}
                  >
                    <span className="block text-sm font-medium text-text-primary">
                      Tab-separated list
                    </span>
                    <span className="mt-0.5 block text-xs text-text-muted">
                      Best for re-importing cards
                    </span>
                  </button>
                  <button
                    type="button"
                    className="rounded-lg px-3 py-2 text-left transition hover:bg-[var(--color-glass-subtle)]"
                    onClick={(event) => {
                      event.currentTarget.closest("details")?.removeAttribute("open");
                      handleExportCards("csv");
                    }}
                  >
                    <span className="block text-sm font-medium text-text-primary">
                      Spreadsheet CSV
                    </span>
                    <span className="mt-0.5 block text-xs text-text-muted">
                      Best for Excel or Google Sheets
                    </span>
                  </button>
                </div>
              </details>
            </SurfaceCard>
          </div>

          {(
            <CardCreationPanel
              userId={user.uid}
              decks={[deck]}
              existingCards={cards}
              topics={topics}
              onTopicsChange={setTopics}
              defaultDeckId={deck.id}
              onCardsCreated={handleCardsCreated}
              onFeedback={handlePanelFeedback}
            />
          )}

        </>
      ) : !loadingCards ? (
        <EmptyState
          emoji="Deck"
          eyebrow="Deck"
          title="This deck could not be loaded"
          description="It may have been deleted or moved. Go back to your deck list to keep organising cards."
          action={<Link href="/dashboard/decks" className="inline-flex min-h-[2.75rem] items-center justify-center rounded-2xl bg-accent px-4 py-2 text-sm font-semibold text-[var(--color-text-inverse)] shadow-accent transition duration-fast hover:bg-accent-hover">Back to decks</Link>}
        />
      ) : null}

      {deck && loadingCards ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-28" />
          ))}
        </div>
      ) : deck && cards.length === 0 ? (
        <EmptyState
          emoji="Cards"
          eyebrow="Empty deck"
          title="No cards yet"
          description="This deck is ready for its first cards. Add a prompt and answer above, and it will join study automatically."
          helperText="New cards automatically join Daily Review when they need practice."
        />
      ) : deck ? (
        <>
          <Input
            placeholder="Search this deck"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
          />
          <CardBulkActions
            userId={user.uid}
            selectableCards={filteredCards}
            decks={otherDecks}
            topics={topics}
            onTopicsChange={setTopics}
            bulk={bulk}
          />

          <DeckDiagramsSection
            cards={cards}
            onEdit={editing.start}
            onPreview={(card) => editing.preview.open(card.id)}
          />
          <DiagramMixUpsSection userId={user.uid} cards={cards} />

          {filteredCards.length === 0 ? (
            <EmptyState
              emoji="Search"
              title="No cards match"
              description={`No cards match "${searchTerm.trim()}". Try a shorter search or check the global Cards page.`}
              action={<Button type="button" variant="secondary" onClick={() => setSearchTerm("")}>Clear search</Button>}
            />
          ) : (
            <div className="grid auto-rows-fr gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredCards.map((card) => (
                <CardTile
                  key={card.id}
                  card={card}
                  topicNamesById={topicNamesById}
                  selected={bulk.selection.idSet.has(card.id)}
                  deleting={editing.rows.isDeleting(card.id)}
                  onSelectClick={(event) => bulk.selection.handleCheckboxClick(card.id, event)}
                  onPreview={() => editing.preview.open(card.id)}
                  onEdit={() => editing.start(card)}
                  onDelete={() => editing.deletion.request(card.id)}
                />
              ))}
            </div>
          )}
        </>
      ) : null}
      <CardPreviewDialog
        card={previewCard ?? null}
        deckName={deck?.name ?? "Deck"}
        duplicateCount={
          previewCard
            ? duplicateCounts.get(getCardDuplicateKey(previewCard))
            : undefined
        }
        topicNames={(previewCard?.topicIds ?? []).flatMap((topicId) => {
          const topic = topicsById.get(topicId);
          return topic ? [topic.name] : [];
        })}
        onClose={editing.preview.close}
        onEdit={editing.preview.edit}
      />
      <DiagramEditorDialog
        start={diagramStart}
        userId={user.uid}
        deckId={deck?.id ?? deckId}
        deckName={deck?.name ?? "Deck"}
        topics={topics}
        onTopicsChange={setTopics}
        onClose={() => setDiagramStart(null)}
        onSaved={(result) => {
          setDiagramStart(null);
          // Labels moved to another deck stay listed there, not here.
          const inThisDeck = result.cards.filter((card) => card.deckId === deckId);
          setCards((prev) => mergeSavedDiagramCards(prev, inThisDeck, result.removedCardIds));
          success(`Diagram saved: ${result.cards.length} label card${result.cards.length === 1 ? "" : "s"}.`);
        }}
        onDeleted={(removedIds) => {
          setDiagramStart(null);
          const removed = new Set(removedIds);
          setCards((prev) => prev.filter((card) => !removed.has(card.id)));
          setSelectedCardIds((prev) => prev.filter((id) => !removed.has(id)));
          success("Diagram deleted.");
        }}
      />
      <CardEditorDialog
        card={editingCard}
        draft={editing.draft}
        userId={user.uid}
        topics={topics}
        topicNamesById={topicNamesById}
        deckName={deck?.name ?? "Deck"}
        duplicateCount={
          editingCard
            ? duplicateCounts.get(getCardDuplicateKey(editingCard))
            : undefined
        }
        saving={editingCard ? editing.rows.isSaving(editingCard.id) : false}
        error={editing.error}
        onDraftChange={editing.rows.updateDraft}
        onTopicsChange={setTopics}
        onCancel={editing.cancel}
        onSave={() => {
          if (editingCard) void editing.save(editingCard.id);
        }}
      />
    </AppPage>
  );
}
