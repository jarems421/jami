// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CardTile from "@/components/cards/CardTile";
import type { Card } from "@/lib/study/cards";

/*
 * A card in a list shows its Topics, so cards can be sorted without opening
 * the Topics page.
 */

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

let container: HTMLDivElement;
let root: Root;

function card(topicIds: string[]): Card {
  return {
    id: "card-1",
    userId: "sam",
    deckId: "deck-bio",
    front: "What does the mitochondria do?",
    back: "Releases energy in respiration",
    topicIds,
    createdAt: 1,
  } as Card;
}

const topicNamesById = {
  cells: "Cells",
  respiration: "Respiration",
  energy: "Energy",
  enzymes: "Enzymes",
  organelles: "Organelles",
};

function render(props: Partial<Parameters<typeof CardTile>[0]> & { card: Card }) {
  act(() => {
    root.render(
      <CardTile
        topicNamesById={topicNamesById}
        selected={false}
        deleting={false}
        onSelectClick={() => undefined}
        onPreview={() => undefined}
        onEdit={() => undefined}
        onDelete={() => undefined}
        {...props}
      />
    );
  });
}

const topicList = () => container.querySelector('[aria-label="Topics"]');

beforeEach(() => {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("CardTile", () => {
  it("names the card's Topics in its own order", () => {
    render({ card: card(["respiration", "cells"]) });
    const items = [...(topicList()?.querySelectorAll("li") ?? [])].map((item) => item.textContent);
    expect(items).toEqual(["Respiration", "Cells"]);
  });

  it("counts Topics past the first three rather than crowding the tile", () => {
    render({ card: card(["cells", "respiration", "energy", "enzymes", "organelles"]) });
    const items = topicList()?.querySelectorAll("li") ?? [];
    expect(items).toHaveLength(4);
    expect(items[3].textContent).toContain("+2");
    expect(items[3].getAttribute("title")).toBe("Enzymes, Organelles");
  });

  it("leaves out Topics that are no longer active, and says when there are none", () => {
    render({ card: card(["archived-topic"]) });
    expect(topicList()).toBeNull();
    expect(container.textContent).toContain("No topic");
  });

  it("links to the card's deck only where it is given one", () => {
    render({ card: card([]) });
    expect(container.querySelector("a")).toBeNull();

    render({ card: card([]), deckName: "Biology" });
    const link = container.querySelector("a");
    expect(link?.getAttribute("aria-label")).toBe("Open deck Biology");
  });
});
