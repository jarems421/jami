"use client";

import { useEffect, useState } from "react";
import TopicPicker from "@/components/topics/TopicPicker";
import SegmentedChoice from "@/components/decks/source-cards/SegmentedChoice";
import SourceCardReview from "@/components/decks/source-cards/SourceCardReview";
import JamiTutorIcon from "@/components/ui/JamiTutorIcon";
import { useCardImportJob } from "@/hooks/useCardImportJob";
import {
  Button,
  FileField,
  FormDisclosure,
  Input,
  OptionSwitch,
  Select,
  Textarea,
} from "@/components/ui";
import { CARD_SOURCE_TEXT_MAX_LENGTH, type VideoCoverage } from "@/lib/ai/video-card-jobs";
import type { Topic } from "@/lib/material/topics";
import type { Card } from "@/lib/study/cards";
import type { Deck } from "@/lib/study/decks";
import { resolveSourceFileMimeType } from "@/lib/material/source-files";
import { validateSourceUploadFile } from "@/services/study/source-files";
import {
  createStorageFileId,
  deleteStorageFile,
  sanitizeStorageFileName,
  uploadStorageFile,
} from "@/services/firebase/storage-files";
import {
  approveVideoCardJob,
  cancelVideoCardJob,
  createVideoCardJob,
  saveVideoCardDrafts,
} from "@/services/ai/video-card-jobs";

type Props = {
  userId: string;
  decks: Deck[];
  topics: Topic[];
  defaultDeckId?: string;
  onTopicsChange: (topics: Topic[]) => void;
  onCardsCreated: (cards: Card[]) => void;
  onMessage: (message: string, error?: boolean) => void;
};

const COVERAGE_OPTIONS = [
  { value: "focused" as const, label: "Key points", detail: "The essentials for a quick review" },
  { value: "standard" as const, label: "Balanced", detail: "Main ideas, key details and worked examples" },
  { value: "thorough" as const, label: "In-depth", detail: "Mechanisms, exceptions and finer details" },
];

const INPUT_OPTIONS = [["file", "Upload"], ["text", "Paste text"]] as const;

const ACCEPTED_SOURCE_FILES = [
  ".pdf", ".docx", ".pptx", ".txt", ".jpg", ".jpeg", ".png", ".webp",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain", "image/jpeg", "image/png", "image/webp",
].join(",");

function StepLabel({ step, children }: { step: number; children: string }) {
  return (
    <h4 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
      <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--color-glass-medium)] text-2xs tabular-nums text-text-secondary">{step}</span>
      {children}
    </h4>
  );
}

export default function SourceCardCreator({
  userId,
  decks,
  topics,
  defaultDeckId,
  onTopicsChange,
  onCardsCreated,
  onMessage,
}: Props) {
  const [inputKind, setInputKind] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [sourceText, setSourceText] = useState("");
  const [deckId, setDeckId] = useState(defaultDeckId || decks[0]?.id || "");
  const [topicIds, setTopicIds] = useState<string[]>([]);
  const [coverage, setCoverage] = useState<VideoCoverage>("standard");
  const [focus, setFocus] = useState("");
  const [job, setJob] = useCardImportJob(["file", "text"], defaultDeckId);
  const [busy, setBusy] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  useEffect(() => {
    setDeckId((current) => current || defaultDeckId || decks[0]?.id || "");
  }, [decks, defaultDeckId]);

  const start = async () => {
    const text = sourceText.trim();
    if (!deckId || (inputKind === "file" ? !file : !text)) {
      onMessage("Add a source and choose a deck.", true);
      return;
    }
    if (text.length > CARD_SOURCE_TEXT_MAX_LENGTH) {
      onMessage(`Pasted text must be ${CARD_SOURCE_TEXT_MAX_LENGTH.toLocaleString()} characters or fewer.`, true);
      return;
    }

    setBusy(true);
    const id = createStorageFileId();
    let storagePath = "";
    try {
      if (inputKind === "file" && file) {
        const mimeType = validateSourceUploadFile(file) || resolveSourceFileMimeType(file.name, file.type);
        if (!mimeType) throw new Error("This file type is not supported.");
        storagePath = `users/${userId}/cardSourceImports/${id}/${sanitizeStorageFileName(file.name, "source")}`;
        await uploadStorageFile({
          storagePath,
          file,
          contentType: mimeType,
          onProgress: setUploadProgress,
        });
      }

      const created = await createVideoCardJob({
        id,
        sourceKind: inputKind,
        ...(inputKind === "file"
          ? { storagePath, fileName: file?.name, mimeType: file?.type }
          : { contentText: text }),
        deckId,
        topicIds,
        coverage,
        focus: focus.trim() || undefined,
      });
      setJob(created);
      onMessage("Source import started.");
    } catch (error) {
      if (storagePath) await deleteStorageFile(storagePath).catch(() => undefined);
      onMessage(error instanceof Error ? error.message : "Could not start that import.", true);
    } finally {
      setBusy(false);
      setUploadProgress(0);
    }
  };

  const approve = async () => {
    if (!job) return;
    setBusy(true);
    try {
      await saveVideoCardDrafts(job.id, job.drafts);
      const cards = await approveVideoCardJob(job.id);
      onCardsCreated(cards);
      onMessage(`Added ${cards.length} ${cards.length === 1 ? "card" : "cards"}.`);
      setJob(null);
      setFile(null);
      setSourceText("");
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Could not add those cards.", true);
    } finally {
      setBusy(false);
    }
  };

  const discard = async () => {
    if (!job) return;
    setBusy(true);
    try {
      await cancelVideoCardJob(job.id);
      setJob(null);
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Could not discard these drafts.", true);
    } finally {
      setBusy(false);
    }
  };

  if (job) {
    return (
      <SourceCardReview
        job={job}
        setJob={setJob}
        coverageLabel={COVERAGE_OPTIONS.find((option) => option.value === job.coverage)?.label ?? "Balanced"}
        busy={busy}
        setBusy={setBusy}
        onApprove={() => void approve()}
        onDiscard={() => void discard()}
        onTryAnother={() => setJob(null)}
        onMessage={onMessage}
      />
    );
  }

  const ready = Boolean(deckId) && (inputKind === "file" ? Boolean(file) : Boolean(sourceText.trim()));
  return (
    <div className="mt-5 space-y-4 animate-fade-in">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
          <JamiTutorIcon className="size-5" />
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-text-primary">Turn your notes into cards</h3>
          <p className="mt-0.5 max-w-2xl text-sm leading-6 text-text-secondary">
            Jami drafts cards section by section and checks them against your material. Then you swipe through them, fix any yourself, and tell Jami what it missed.
          </p>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-glass-subtle)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <StepLabel step={1}>Your material</StepLabel>
            <SegmentedChoice label="Source" options={INPUT_OPTIONS} value={inputKind} disabled={busy} onChange={setInputKind} />
          </div>

          {inputKind === "file" ? (
            <FileField
              label="Study file"
              hint="PDF, PowerPoint, Word, text or image under 100 MB. For diagrams in slides, export as PDF."
              accept={ACCEPTED_SOURCE_FILES}
              file={file}
              disabled={busy}
              onChange={setFile}
            />
          ) : (
            <Textarea
              label="Study text"
              placeholder="Paste the notes or transcript you want to study."
              rows={8}
              maxLength={CARD_SOURCE_TEXT_MAX_LENGTH}
              value={sourceText}
              disabled={busy}
              onChange={(event) => setSourceText(event.target.value)}
            />
          )}

          {!defaultDeckId ? (
            <Select label="Deck" value={deckId} disabled={busy} onChange={(event) => setDeckId(event.target.value)}>
              <option value="" disabled>Choose a deck</option>
              {decks.map((deck) => <option key={deck.id} value={deck.id}>{deck.name}</option>)}
            </Select>
          ) : null}
        </section>

        <section className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-glass-subtle)] p-4 sm:p-5">
          <StepLabel step={2}>What Jami should make</StepLabel>
          <OptionSwitch label="Coverage" detail="selected" value={coverage} options={COVERAGE_OPTIONS} disabled={busy} onChange={setCoverage} />
          <div className="space-y-2">
            <Input
              label="Focus or study level (optional)"
              placeholder="e.g. GCSE definitions or university-level mechanisms"
              aria-describedby="source-card-focus-hint"
              value={focus}
              onChange={(event) => setFocus(event.target.value)}
              maxLength={500}
              disabled={busy}
            />
            <p id="source-card-focus-hint" className="text-xs leading-5 text-text-muted">
              Name the topics, question types or course level you want. Leave blank to cover the material at its own level.
            </p>
          </div>
          <FormDisclosure title="Topics" summary={topicIds.length ? `${topicIds.length} selected` : "Optional"}>
            <TopicPicker
              userId={userId}
              topics={topics}
              selectedTopicIds={topicIds}
              onChange={setTopicIds}
              onTopicsChange={onTopicsChange}
              disabled={busy}
            />
          </FormDisclosure>
        </section>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <p className="text-xs text-text-muted">You review every card before it’s added.</p>
        <Button
          size="lg"
          className="w-full sm:w-auto"
          disabled={busy || !ready}
          onClick={() => void start()}
        >
          {!busy ? <JamiTutorIcon className="size-4" /> : null}
          {busy ? (uploadProgress ? `Uploading ${uploadProgress}%` : "Preparing…") : "Create cards"}
        </Button>
      </div>
    </div>
  );
}
