import { describe, expect, it } from "vitest";
import {
  buildSourceCardThread,
  sourceCardLocation,
  sourceCardPromptStarters,
  sourceCardUnit,
} from "@/lib/ai/source-card-review";
import type { VideoCardDraft, VideoCardJob } from "@/lib/ai/video-card-jobs";

const draft = (id: string): VideoCardDraft => ({ id, front: `Front ${id}`, back: `Back ${id}`, selected: true, evidenceIds: [] });

const job = (overrides: Partial<VideoCardJob> = {}) => ({
  status: "ready" as const,
  title: "Lecture 3",
  drafts: [draft("one"), draft("two")],
  warnings: [],
  ...overrides,
});

describe("source card review thread", () => {
  it("opens with the student's request and what Jami made", () => {
    const thread = buildSourceCardThread(job({ focus: "Just the enzymes" }), [], "In-depth");
    expect(thread).toEqual([
      { id: "opening", role: "student", text: "Make in-depth cards from “Lecture 3”.\nJust the enzymes" },
      expect.objectContaining({ id: "made", role: "jami", status: "done", text: expect.stringMatching(/^I made 2 cards\./) }),
    ]);
  });

  it("only shows Jami working while the first batch is being made", () => {
    expect(buildSourceCardThread(job({ status: "running", drafts: [] }), [], "Balanced")).toHaveLength(1);
  });

  it("explains a failed import", () => {
    const thread = buildSourceCardThread(job({ status: "failed", failureMessage: "No readable text." }), [], "Balanced");
    expect(thread[1]).toMatchObject({ role: "jami", status: "failed", text: "No readable text." });
  });

  it("carries warnings as notes on Jami's first message", () => {
    const thread = buildSourceCardThread(job({ warnings: [{ id: "w", message: "Some slides were scanned." }] }), [], "Balanced");
    expect(thread[1]).toMatchObject({ notes: ["Some slides were scanned."] });
  });

  it("answers each request, pointing at the first new card", () => {
    const drafts = [draft("req-1:a"), draft("one"), draft("req-1:b"), draft("two")];
    const thread = buildSourceCardThread(
      job({ drafts, followUp: { id: "req-1", status: "completed", added: 2 } }),
      [{ id: "req-1", text: "You missed slide 4" }],
      "Balanced"
    );
    expect(thread[1]).toMatchObject({ text: expect.stringMatching(/^I made 2 cards\./) });
    expect(thread.slice(2)).toEqual([
      { id: "req-1:ask", role: "student", text: "You missed slide 4" },
      expect.objectContaining({ role: "jami", status: "done", text: "I added 2 new cards, in order with the rest.", firstNewIndex: 0 }),
    ]);
  });

  it("keeps earlier answers once a newer request replaces the job's follow-up", () => {
    const thread = buildSourceCardThread(
      job({ drafts: [draft("one"), draft("req-2:a")], followUp: { id: "req-2", status: "running" } }),
      [
        { id: "req-1", text: "Definitions", outcome: { id: "req-1", status: "completed", added: 0 } },
        { id: "req-2", text: "Slide 9" },
      ],
      "Balanced"
    );
    expect(thread.map((message) => message.role === "jami" ? message.status : message.text)).toEqual([
      expect.any(String), "done", "Definitions", "done", "Slide 9", "working",
    ]);
    expect(thread[3]).toMatchObject({ text: expect.stringMatching(/^I found no additional cards/) });
  });

  it("shows the job's last request after a reload, without the student's words", () => {
    const thread = buildSourceCardThread(
      job({ followUp: { id: "req-1", status: "failed", message: "This review is full." } }),
      [],
      "Balanced"
    );
    expect(thread).toHaveLength(3);
    expect(thread[2]).toMatchObject({ role: "jami", status: "failed", text: "This review is full." });
  });
});

describe("source card wording", () => {
  it("talks about slides, pages or sections by source", () => {
    expect(sourceCardUnit({ sourceKind: "file", fileName: "Week 3.PPTX" })).toEqual({ one: "slide", all: "slides" });
    expect(sourceCardUnit({ sourceKind: "file", fileName: "notes.pdf" })).toEqual({ one: "page", all: "file" });
    expect(sourceCardUnit({ sourceKind: "text" })).toEqual({ one: "section", all: "notes" });
    expect(sourceCardPromptStarters({ sourceKind: "file", fileName: "a.pptx" })[0]).toEqual({
      label: "Missed a slide",
      text: "You missed some cards on slide ",
    });
  });

  it("names where a card came from", () => {
    const evidence = new Map([["e", { id: "e", timestampSeconds: 0, kind: "concept" as const, summary: "", facts: [], pageNumber: 4 }]]);
    expect(sourceCardLocation({ ...draft("one"), evidenceIds: ["missing", "e"] }, evidence, "slide")).toBe("Slide 4");
    expect(sourceCardLocation(draft("two"), evidence, "slide")).toBeNull();
  });
});
