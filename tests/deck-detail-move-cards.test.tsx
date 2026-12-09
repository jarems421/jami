// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Card } from "@/lib/study/cards";

/*
 * A deck's page: its cards show their Topics, and cards put in the wrong deck
 * can be moved to another without being made again.
 */

const mocks = vi.hoisted(() => ({
  getDeckById: vi.fn(),
  getDecks: vi.fn(),
  getCardsForDeck: vi.fn(),
  moveCardsToDeck: vi.fn(),
  getActiveTopics: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useParams: () => ({ id: "deck-bio" }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/providers/UserProvider", () => ({ useUser: () => ({ user: { uid: "sam" } }) }));
vi.mock("@/components/layout/AppPage", () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
for (const path of [
  "@/components/decks/CardCreationPanel",
  "@/components/decks/diagram/DeckDiagramsSection",
  "@/components/decks/diagram/DiagramMixUpsSection",
  "@/components/decks/diagram/DiagramEditorDialog",
  "@/components/decks/CardPreviewDialog",
  "@/components/decks/CardEditorDialog",
  "@/components/topics/TopicPicker",
]) {
  vi.doMock(path, () => ({ default: () => null }));
}
vi.mock("@/hooks/useCardEditing", () => ({
  useCardEditing: () => ({
    card: null,
    draft: null,
    error: null,
    start: vi.fn(),
    save: vi.fn(),
    cancel: vi.fn(),
    preview: { card: null, open: vi.fn(), close: vi.fn(), edit: vi.fn() },
    deletion: { pendingCardId: null, request: vi.fn(), close: vi.fn(), confirm: vi.fn() },
    rows: { isDeleting: () => false, isSaving: () => false, updateDraft: vi.fn() },
  }),
}));
vi.mock("@/services/study/decks", () => ({
  getDeckById: mocks.getDeckById,
  getDecks: mocks.getDecks,
}));
vi.mock("@/services/study/cards", () => ({
  getCardsForDeck: mocks.getCardsForDeck,
  moveCardsToDeck: mocks.moveCardsToDeck,
  deleteCards: vi.fn(),
  setCardTopicsInBulk: vi.fn(),
}));
vi.mock("@/services/study/topics", () => ({ getActiveTopics: mocks.getActiveTopics }));
vi.mock("@/services/study/card-images", () => ({ deleteCardImageFiles: vi.fn() }));
vi.mock("@/services/study/image-occlusion", () => ({ releaseDiagramLabels: vi.fn() }));

const biology = { id: "deck-bio", name: "Biology", userId: "sam", createdAt: 2 };
const chemistry = { id: "deck-chem", name: "Chemistry", userId: "sam", createdAt: 1 };

function card(id: string, front: string, topicIds: string[]): Card {
  return { id, userId: "sam", deckId: "deck-bio", front, back: "answer", topicIds, createdAt: 1 } as Card;
}

let container: HTMLDivElement;
let root: Root;

async function renderPage() {
  const { default: DeckDetailPageClient } = await import("@/components/decks/DeckDetailPageClient");
  await act(async () => {
    root.render(<DeckDetailPageClient />);
  });
  await vi.waitFor(() => expect(container.textContent).toContain("Rates of reaction"));
}

function destinationSelect() {
  return [...container.querySelectorAll("select")].find(
    (select) => select.options[0]?.textContent === "Choose destination deck"
  );
}

function button(text: string) {
  return [...container.querySelectorAll("button")].find((candidate) => candidate.textContent === text);
}

async function choose(select: HTMLSelectElement | undefined | null, value: string) {
  await act(async () => {
    if (!select) return;
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function checkbox(front: string) {
  return container.querySelector<HTMLInputElement>(`input[aria-label="Select card: ${front}"]`);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getDeckById.mockResolvedValue(biology);
  mocks.getDecks.mockResolvedValue([biology, chemistry]);
  mocks.getCardsForDeck.mockResolvedValue([
    card("card-cell", "What is a cell?", ["cells"]),
    card("card-rate", "Rates of reaction", ["kinetics"]),
  ]);
  mocks.getActiveTopics.mockResolvedValue([
    { id: "cells", name: "Cells" },
    { id: "kinetics", name: "Kinetics" },
  ]);
  mocks.moveCardsToDeck.mockResolvedValue(undefined);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("deck page", () => {
  it("shows each card's Topics on its tile", async () => {
    await renderPage();
    const topics = [...container.querySelectorAll('[aria-label="Topics"]')].map((list) => list.textContent);
    expect(topics).toEqual(["Cells", "Kinetics"]);
  });

  it("moves selected cards to another deck, and they leave this one", async () => {
    await renderPage();

    await act(async () => {
      checkbox("Rates of reaction")?.click();
    });
    const select = destinationSelect();
    const destinations = [...(select?.options ?? [])].map((option) => option.textContent);
    // Not this deck: moving a card to where it already is would do nothing.
    expect(destinations).toEqual(["Choose destination deck", "Chemistry"]);

    await choose(select, "deck-chem");
    await act(async () => {
      button("Move 1 card")?.click();
    });

    expect(mocks.moveCardsToDeck).toHaveBeenCalledWith(["card-rate"], "deck-chem");
    expect(checkbox("Rates of reaction")).toBeNull();
    expect(checkbox("What is a cell?")).not.toBeNull();
    expect(container.textContent).toContain("Moved 1 card.");
  });

  it("selects a whole Topic, or every card, and moves them together", async () => {
    mocks.getCardsForDeck.mockResolvedValue([
      card("card-cell", "What is a cell?", ["cells"]),
      card("card-nucleus", "What does the nucleus do?", ["cells"]),
      card("card-rate", "Rates of reaction", ["kinetics"]),
      card("card-loose", "Loose card", []),
    ]);
    await renderPage();

    const topicSelect = container.querySelector<HTMLSelectElement>(
      'select[aria-label="Select the cards in a Topic"]'
    );
    expect([...(topicSelect?.options ?? [])].map((option) => option.textContent)).toEqual([
      "Select a Topic…",
      "Cells (2)",
      "Kinetics (1)",
      "No Topic (1)",
    ]);

    await choose(topicSelect, "cells");
    expect(checkbox("What is a cell?")?.checked).toBe(true);
    expect(checkbox("What does the nucleus do?")?.checked).toBe(true);
    expect(checkbox("Rates of reaction")?.checked).toBe(false);
    expect(container.textContent).toContain("2 cards selected");

    await act(async () => button("Deselect all")?.click());
    expect(container.textContent).toContain("Select cards to move or delete");

    await act(async () => button("Select all 4")?.click());
    expect(container.textContent).toContain("4 cards selected");
    await choose(destinationSelect(), "deck-chem");
    await act(async () => button("Move 4 cards")?.click());

    expect(mocks.moveCardsToDeck).toHaveBeenCalledWith(
      ["card-cell", "card-nucleus", "card-rate", "card-loose"],
      "deck-chem"
    );
    expect(container.textContent).toContain("Moved 4 cards.");
  });

  it("says so when there is no other deck to move into", async () => {
    mocks.getDecks.mockResolvedValue([biology]);
    await renderPage();

    await act(async () => {
      checkbox("Rates of reaction")?.click();
    });
    expect(destinationSelect()).toBeUndefined();
    expect(container.textContent).toContain("Make another deck to move cards into it.");
  });
});
