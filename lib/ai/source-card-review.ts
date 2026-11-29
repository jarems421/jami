import type { VideoCardDraft, VideoCardEvidence, VideoCardJob } from "@/lib/ai/video-card-jobs";

type FollowUp = NonNullable<VideoCardJob["followUp"]>;

/** Something the student asked for in this review, with how it ended once a newer request replaced it. */
export type SourceCardRequest = { id: string; text: string; outcome?: FollowUp };

export type SourceCardThreadMessage =
  | { id: string; role: "student"; text: string }
  | { id: string; role: "jami"; status: "working" | "done" | "failed"; text: string; notes?: string[]; firstNewIndex?: number };

/** What one part of the source is called, so the conversation talks about slides when the file has them. */
export function sourceCardUnit(job: Pick<VideoCardJob, "sourceKind" | "fileName">) {
  if (job.sourceKind === "text") return { one: "section", all: "notes" };
  if (/\.pptx$/i.test(job.fileName ?? "")) return { one: "slide", all: "slides" };
  return { one: "page", all: "file" };
}

/** Where a draft came from in the file, read from its evidence, e.g. "Slide 4". */
export function sourceCardLocation(
  draft: VideoCardDraft,
  evidenceById: ReadonlyMap<string, VideoCardEvidence>,
  unit: string
) {
  for (const id of draft.evidenceIds) {
    const page = evidenceById.get(id)?.pageNumber;
    if (page) return `${unit[0].toUpperCase()}${unit.slice(1)} ${page}`;
  }
  return null;
}

/** Ready-made openings for the request box. They fill it in; nothing is sent until the student sends it. */
export function sourceCardPromptStarters(job: Pick<VideoCardJob, "sourceKind" | "fileName">) {
  const unit = sourceCardUnit(job);
  return [
    { label: `Missed a ${unit.one}`, text: `You missed some cards on ${unit.one} ` },
    { label: "Go through it again", text: `Go through the ${unit.all} again and add anything you missed` },
    { label: "Key definitions", text: "Add cards for the key definitions" },
    { label: "Worked examples", text: "Add cards for the worked examples" },
  ];
}

function reply(followUp: FollowUp, drafts: readonly VideoCardDraft[], prefix = ""): SourceCardThreadMessage {
  const id = `${followUp.id}:reply`;
  if (followUp.status === "running") return { id, role: "jami", status: "working", text: "Checking the source for that…" };
  if (followUp.status === "failed") {
    return { id, role: "jami", status: "failed", text: followUp.message || "Jami couldn’t finish checking the source. Try again." };
  }
  const added = followUp.added ?? 0;
  const firstNewIndex = drafts.findIndex((draft) => draft.id.startsWith(`${followUp.id}:`));
  return {
    id,
    role: "jami",
    status: "done",
    text: prefix + (added
      ? `I added ${added} new ${added === 1 ? "card" : "cards"}, in order with the rest.`
      : "I found no additional cards for that. Try a different page or topic."),
    notes: followUp.message ? [followUp.message] : undefined,
    firstNewIndex: firstNewIndex >= 0 ? firstNewIndex : undefined,
  };
}

/**
 * The review as a conversation: what the student asked Jami to make, what it
 * made, and each request for more since.
 *
 * Only the latest request lives on the job, so earlier ones in this sitting
 * are the student's own list. After a reload that list is empty, and the
 * latest request on the job still shows, as Jami's reply alone.
 */
export function buildSourceCardThread(
  job: Pick<VideoCardJob, "status" | "title" | "focus" | "drafts" | "warnings" | "followUp" | "failureMessage">,
  requests: readonly SourceCardRequest[],
  coverageLabel: string
): SourceCardThreadMessage[] {
  const thread: SourceCardThreadMessage[] = [{
    id: "opening",
    role: "student",
    text: `Make ${coverageLabel.toLowerCase()} cards from “${job.title}”.${job.focus ? `\n${job.focus}` : ""}`,
  }];
  if (job.status === "failed") {
    thread.push({ id: "made", role: "jami", status: "failed", text: job.failureMessage || "Jami couldn’t make cards from this source." });
    return thread;
  }
  if (job.status !== "ready") return thread;

  const made = job.drafts.filter((draft) => !requests.some((request) => draft.id.startsWith(`${request.id}:`))
    && !(job.followUp && draft.id.startsWith(`${job.followUp.id}:`))).length;
  thread.push({
    id: "made",
    role: "jami",
    status: "done",
    text: `I made ${made} ${made === 1 ? "card" : "cards"}. Swipe through them, edit any yourself, or tell me what I missed.`,
    notes: job.warnings.length ? job.warnings.map((warning) => warning.message) : undefined,
  });
  for (const request of requests) {
    thread.push({ id: `${request.id}:ask`, role: "student", text: request.text });
    const outcome = request.outcome ?? (job.followUp?.id === request.id ? job.followUp : undefined);
    if (outcome) thread.push(reply(outcome, job.drafts));
  }
  if (job.followUp && !requests.some((request) => request.id === job.followUp?.id)) {
    thread.push(reply(job.followUp, job.drafts, job.followUp.status === "completed" ? "From your last request: " : ""));
  }
  return thread;
}
