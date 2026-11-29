"use client";

import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import SourceCardChat from "@/components/decks/source-cards/SourceCardChat";
import SourceCardViewer, { type SourceCardView } from "@/components/decks/source-cards/SourceCardViewer";
import { Button, ElapsedTime, ProgressBar, Skeleton } from "@/components/ui";
import {
  buildSourceCardThread,
  sourceCardPromptStarters,
  sourceCardUnit,
  type SourceCardRequest,
} from "@/lib/ai/source-card-review";
import type { VideoCardJob } from "@/lib/ai/video-card-jobs";
import { requestMoreSourceCards } from "@/services/ai/video-card-jobs";

const STAGE_LABELS: Record<VideoCardJob["stage"], string> = {
  preparing: "Preparing your source",
  reading_video: "Reading your source",
  creating_cards: "Drafting cards across the source",
  checking_cards: "Checking accuracy and coverage",
  ready: "Ready to review",
};

type Props = {
  job: VideoCardJob;
  setJob: Dispatch<SetStateAction<VideoCardJob | null>>;
  coverageLabel: string;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  onApprove: () => void;
  onDiscard: () => void;
  onTryAnother: () => void;
  onMessage: (message: string, error?: boolean) => void;
};

/**
 * A source import from the moment it starts: Jami making the cards, then the
 * drafts beside a conversation with Jami about them. Cards are swiped through
 * or seen all at once and edited by hand; the chat asks for more.
 */
export default function SourceCardReview({
  job,
  setJob,
  coverageLabel,
  busy,
  setBusy,
  onApprove,
  onDiscard,
  onTryAnother,
  onMessage,
}: Props) {
  const [requests, setRequests] = useState<{ jobId: string; items: SourceCardRequest[] }>({ jobId: job.id, items: [] });
  // The open card is held by id, so cards Jami inserts before it do not move the student off it.
  const [place, setPlace] = useState<{ jobId: string; draftId: string; view: SourceCardView }>({ jobId: job.id, draftId: "", view: "one" });
  const [message, setMessage] = useState("");
  const asked = requests.jobId === job.id ? requests.items : [];
  const index = Math.max(0, place.jobId === job.id ? job.drafts.findIndex((draft) => draft.id === place.draftId) : 0);
  const view = place.jobId === job.id ? place.view : "one";
  const checkingMore = job.followUp?.status === "running";
  const reviewBusy = busy || checkingMore;
  const unit = sourceCardUnit(job);

  const evidenceById = useMemo(() => new Map(job.evidence.map((entry) => [entry.id, entry])), [job.evidence]);
  const newDraftIds = useMemo(() => {
    const latest = job.followUp?.id;
    return new Set(latest ? job.drafts.filter((draft) => draft.id.startsWith(`${latest}:`)).map((draft) => draft.id) : []);
  }, [job.drafts, job.followUp?.id]);
  const thread = buildSourceCardThread(job, asked, coverageLabel);
  const selectedCount = job.drafts.filter((draft) => draft.selected).length;
  const openCard = (next: number) => setPlace({ jobId: job.id, draftId: job.drafts[next]?.id ?? "", view: "one" });

  const changeDrafts = (change: (drafts: VideoCardJob["drafts"]) => VideoCardJob["drafts"]) =>
    setJob((current) => current ? { ...current, drafts: change(current.drafts) } : current);

  const send = async () => {
    const text = message.trim();
    if (!text || reviewBusy) return;
    setBusy(true);
    try {
      const next = await requestMoreSourceCards(job.id, text, job.updatedAt, job.drafts);
      const previous = job.followUp;
      setRequests({
        jobId: job.id,
        items: [
          ...asked.map((item) => item.id === previous?.id && !item.outcome ? { ...item, outcome: previous } : item),
          ...(next.followUp ? [{ id: next.followUp.id, text }] : []),
        ],
      });
      setJob(next);
      setMessage("");
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Could not ask for more cards.", true);
    } finally {
      setBusy(false);
    }
  };

  const making = job.status === "queued" || job.status === "running";
  const progress = making ? (
    <div role="status">
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium text-text-primary">{STAGE_LABELS[job.stage]}</span>
        <span className="flex gap-2 text-xs tabular-nums text-text-muted">
          <ElapsedTime startedAt={job.createdAt} label="Making cards for" />
          <span>{job.progress}%</span>
        </span>
      </div>
      <ProgressBar className="mt-3" progress={job.progress} size="sm" variant="warm" />
      <Button className="mt-3" size="sm" variant="ghost" onClick={onDiscard}>Cancel</Button>
    </div>
  ) : undefined;

  const closedReason = making
    ? "You can ask for more once the first cards are ready."
    : job.status === "failed"
      ? "This source couldn’t be turned into cards."
      : !job.canRequestMore
        ? "Jami can’t look at this source again. Add the cards you want to keep."
        : null;

  const ready = job.status === "ready" && job.drafts.length > 0;
  return (
    <div className="mt-5 space-y-4 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-text-primary">
            {ready ? `Review ${job.drafts.length} ${job.drafts.length === 1 ? "draft" : "drafts"}` : making ? "Making your cards" : "Cards from your source"}
          </h3>
          <p className="mt-0.5 truncate text-sm text-text-muted">
            {job.title}{ready ? ` · ${selectedCount} kept` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {job.status === "failed" ? (
            <Button variant="secondary" onClick={onTryAnother}>Try another</Button>
          ) : null}
          {job.status === "ready" ? (
            <>
              <Button variant="ghost" disabled={reviewBusy} onClick={onDiscard}>Discard</Button>
              <Button disabled={reviewBusy || !selectedCount} onClick={onApprove}>
                Add {selectedCount} {selectedCount === 1 ? "card" : "cards"}
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(19rem,25rem)]">
        <div className="min-w-0">
          {ready ? (
            <SourceCardViewer
              drafts={job.drafts}
              evidenceById={evidenceById}
              unit={unit.one}
              newDraftIds={newDraftIds}
              index={index}
              view={view}
              disabled={reviewBusy}
              onIndexChange={(next) => setPlace({ jobId: job.id, draftId: job.drafts[next]?.id ?? "", view })}
              onViewChange={(next) => setPlace({ jobId: job.id, draftId: job.drafts[index]?.id ?? "", view: next })}
              onOpen={openCard}
              onEdit={(id, field, value) => changeDrafts((drafts) => drafts.map((draft) => draft.id === id ? { ...draft, [field]: value } : draft))}
              onToggle={(id) => changeDrafts((drafts) => drafts.map((draft) => draft.id === id ? { ...draft, selected: !draft.selected } : draft))}
              onSetAll={(selected) => changeDrafts((drafts) => drafts.map((draft) => ({ ...draft, selected })))}
            />
          ) : making ? (
            <div aria-hidden="true" className="space-y-4">
              <Skeleton className="h-8 w-48 rounded-full" />
              <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-panel)] p-5 shadow-e1 sm:p-7">
                <Skeleton className="h-3 w-12" />
                <Skeleton className="mt-3 h-6 w-4/5" />
                <div className="my-5 border-t border-[var(--color-border)]" />
                <Skeleton className="h-3 w-12" />
                <Skeleton className="mt-3 h-4 w-full" />
                <Skeleton className="mt-2 h-4 w-2/3" />
              </div>
            </div>
          ) : (
            <p className="rounded-2xl border border-dashed border-[var(--color-border)] p-6 text-sm text-text-muted">
              No cards to review.
            </p>
          )}
          {job.status === "ready" ? (
            <p className="mt-4 text-xs leading-5 text-text-muted">
              The uploaded file and source evidence are removed after you add or discard this batch.
            </p>
          ) : null}
        </div>

        <SourceCardChat
          thread={thread}
          progress={progress}
          starters={sourceCardPromptStarters(job)}
          value={message}
          onChange={setMessage}
          onSend={() => void send()}
          onShowCard={openCard}
          closedReason={closedReason}
          busy={reviewBusy}
        />
      </div>
    </div>
  );
}
