# Diagram cards (image occlusion)

A student adds a picture, such as a heart, a cell, a map or a lecture slide, and
covers its labels. By default the diagram is **one card**: every label covered,
uncovered one at a time to check, then rated once. A student can instead choose
**a card for each label**, each on its own schedule (Anki's "Hide all, guess
one"), and switch either way later.

## How a student uses it

1. **Add a picture.** From the *Diagram* tab of *Add cards* (on a deck page or
   the Cards page): choose a file, take a photo (touch devices), paste a
   screenshot, drop a file, or pick a page from a PDF in the Library. Photos are
   scaled to 2,400px on the long edge before upload. A PDF page opens in the
   crop step.
2. **Crop** (optional, for new pictures). Drag across the diagram to frame it.
   After saving a cropped diagram, *Crop another from it* opens the same page
   or picture again, so one slide with three diagrams becomes three diagrams.
   Once labelling has started, the toolbar offers *Crop* and *Preview*; there
   is no button to swap the picture there.
3. **One question: are the labels written on the picture?**
   - *It has labels*: when flashcard AI is on, a second question asks who
     covers them. *Jami covers them* runs *Find the labels for me* straight
     away. *I'll cover them myself* sends nothing, so a student can cover only
     the labels they want to learn and leave the rest showing.
   - *It has no labels*: box each part and type its name, or box a space beside
     the part and draw a line to it (see *Lines* below).
4. **Cover the labels.** Pick a tool, then work on the picture:
   - **Box** or **Oval**: drag to draw. A tap drops a box shaped like a label,
     which is the quickest way on a phone. Tapping an existing box selects it.
   - **Trace an outline**: draw round an irregular part (a lobe, a bone) with a
     finger, pen or mouse. The path is simplified to at most 64 points and
     becomes a polygon, which moves and resizes like a box.
   - **Line to the part** (*name the parts* only): drag from a name's box to
     the part it names. With a label selected, a tap anywhere points its line
     there, which is the way on a phone. Each row in the label list also has a
     line button that picks up this tool for that label, or removes its line.
     The line's end and middle have handles; dragging the middle bends it.
   - Drag a box to move it in any tool except Line.
   - The selected box has corner handles in every tool. Use **Rotate** in its
     label row to turn the box and its name together. Negative angles slope up
     to the right. **Reset** returns it to horizontal. Each shape stores its
     own optional clockwise angle in degrees.
   - Undo and redo cover boxes, label text, lines, groups and found labels. A
     drag undoes in one step, and so does typing one label.
   - Keyboard: B, O and F switch tools, and L picks up the Line tool when
     naming parts. Arrows nudge the selected box
     (hold Shift to move further). Delete removes it. Esc deselects.
     Ctrl/Cmd+Z undoes, and Shift+Ctrl/Cmd+Z or Ctrl+Y redoes. +, - and 0 zoom.
   - **Find the labels for me** (cover mode, when flashcard AI is on) asks the
     AI to box every printed label and fill in its words. See *Finding printed
     labels* below.
5. **The label list** is one row per box: its number, its name, and remove.
   In *name the parts* each row asks for the part's name and has a line
   button. In *cover them* a row
   shows a name only when it has one (found by Jami, or from before), so it can
   be corrected; otherwise the picture says it, and nothing is asked.
6. **How do you want to study it?** (two or more labels): *One card* (the
   default) or *A card for each label*. Changing it on a saved diagram replaces
   its cards, and the editor says their review history starts again.
7. **Preview** steps through every card as it will be studied. Then **Save**.

The editor used to offer, per label, other accepted answers, a note and extra
boxes, and per diagram, groups asked together, a question, "hide all / hide
just that one" and line ends. They made a two-minute job feel like a form and
are no longer shown. A diagram saved with any of them keeps them, and they
still work in study.

Each diagram on the deck page has *Preview*, the same card preview as any
other card, and *Edit*. The old *Go over it* walkthrough (with *Show strength*
and *Uncover one*) and *Label again* were removed: studying the card is how a
diagram is gone over, and editing is how it is changed. Diagrams already saved
by *Label again* share their stored picture and keep working. Below the
diagrams, *Your mix-ups* lists the labels the student keeps giving for each
other (see *Studying*).

Works on phone, iPad and desktop. On a phone the list sits under the picture,
and on a large screen beside it.

## The two kinds of picture

| Setting | When | How a label is drawn | Label text |
| --- | --- | --- | --- |
| **Cover them** (`cover`) | The picture prints its labels | A solid box hides the printed word; revealing the card uncovers it | Optional. Unnamed labels can only be flipped |
| **Name the parts** (`name`) | The picture has no labels | An outline around the part; the name is written beside it on reveal | Required |

**Lines.** In *name the parts*, a label with a line becomes a *label slot*.
The student puts the box in the margin, the way a textbook does, and the line
points at the structure. When studying, the slot is blank and the line shows
exactly what is being asked; revealing the card writes the name inside the
slot. With "hide all", the other slots stay blank but keep their lines, so the
card reads like a fill-in-the-labels worksheet. A label without a line keeps
the ring-around-the-part style. In *cover*, a line points from the covered
label to its part. The asked label's line is always drawn on top.

**Blank covers, in a colour.** Every cover, slot and ring is drawn blank: no
"?" or other mark on the part being asked. The colour button in the editor's
toolbar gives a diagram the theme's accent (the default) or one of
`OCCLUSION_COVER_COLORS` (coral, gold, mint, sky, slate): its covers, the
asked label's ring, slot and line, and the editor's own boxes. It is saved as
`diagram.coverColor`, a name rather than a colour value, and an unknown name
on read is dropped, so the diagram falls back to the accent. The colours live
only in `app/globals.css` (`.occlusion-cover--*`, read through
`--occlusion-cover`). Their class names are written out whole in
`OCCLUSION_COVER_COLOR_CLASSES`: Tailwind drops a class it cannot find in the
source, and a name assembled from parts is one it cannot find.

**No list of names for printed labels.** When a card is turned, the names are
written under the picture only in *name the parts*
(`getRevealedAnswerWords`). A covered label is printed on the picture, so
uncovering it is the answer. Its name, typed or found by Jami, is still kept
and still marks typed answers and multiple choice.

`describeOcclusionMask` in `lib/study/image-occlusion.ts` is the single table of
what each label draws in each state (box style, words inside or beside, line,
and the amber *confused* look). The study card, the previews and the tests
all use it.

A diagram hides every other label while one is asked. Older diagrams may have
been saved with "Hide just that one", which still applies to them. Multiple
choice always hides every other label, because those labels are its options.

## Studying

Every diagram card goes through the ordinary study pipeline (FSRS, Learning
Engine evidence, offline queue). No special path exists.

- **One card for the whole diagram** is a group of every label (the reserved
  group `whole-diagram`, never shown as a group in the editor). The front has
  every label covered and each box can be tapped to uncover it, "Tap each label
  to check it (2 of 13)". Once every label is uncovered the card turns on its
  own (after a short pause, so the last one can be read); *Show all labels*
  turns it early. The back shows every label, and it is rated once. Flip only.
  Its strength colours every box on the deck page.
- **Size:** a diagram card is sized by the screen (about 70% of its height)
  rather than the fixed 16:9 of a text card, with less padding, so a tall
  diagram is not squeezed into a thin strip.

- **Flip:** the box is highlighted as the question, then uncovered. The back has
  *Show every label*, which works like Anki's *Toggle masks*.
- **Type the answer:** marked against the label's words and its other accepted
  answers, like any short answer. Available when the label has words.
- **Multiple choice:** the wrong options are the diagram's other labels. This is
  the one place options are borrowed rather than written for the card (see
  `getDiagramDistractorPool`): a diagram's other labels are the same kind of
  thing and are its real confusions. Accepted answers are never used as wrong
  options. The card needs three other named labels whose length is close to the
  answer's, otherwise it is not asked this way.
- **Group cards** are flip only (`diagram-group` in `mode-eligibility.ts`): the
  prompt names how many labels to give, and the back lists them all.
- **Gap fill:** never, since a label is too short to gap.
- Diagram cards are never sent for AI preparation. Everything is deterministic.
- **Zoom:** the study card has a magnifier. The zoom view takes pinch, scroll,
  double-tap and the +/- buttons; a drag never counts as a tap on a box.

**Mix-ups.** When a typed or chosen answer is exactly another label on the same
diagram, the answer is wrong outright, without asking the AI to check it,
however many words it shares with the right one ("right atrium" for the left
atrium). The reveal outlines the label the student named in amber, next to the
one asked, and says which is which. The review event records the other label's
id as `confusedWithLabelId` (see *Data model*).

**Your mix-ups** on the deck page lists the pairs of labels a student has given
for each other, across the deck's diagrams: most often first, then most recent,
each with how many times and when last ("3 times, last yesterday"). It appears
only once there is a mix-up, and nothing on the page waits for it. *Compare*
opens the pair on its diagram, the first label outlined in purple and the other
in amber as the study reveal does, every other label as the picture shows it,
with each label's name and note below. *Cover both* hides the two and a tap
uncovers each, to check which is which. Like the rest of the deck page this is
practice only: it never changes a schedule or the Learning Engine. Only cards
that ask one label and have been answered are read (at most 600, the most
studied first), since only they can record a mix-up.

**Strength** (`lib/study/card-strength.ts`) is one of four words, from the card's
own schedule: *strong* (green), *building* (amber), *needs focus* (red) or *not
studied yet* (grey). A card never reviewed is never called weak. The deck page's
diagram thumbnails use the same colours.

## Finding printed labels

On demand only: the student presses *Find the labels for me*. Nothing runs when
a picture is added.

- The picture (JPEG, at most 1,600px) goes to `POST /api/ai/diagram-labels`,
  which asks the `documentVision` model for each printed label's words and box.
  A stored picture is read from Storage by path, and only under the student's
  own `cardImages` folder.
- `parseDetectedLabels` (`lib/study/diagram-label-detection.ts`) drops boxes
  that are too big to be a label, too long to be one, or duplicates, and strips
  list numbers ("1.") from the words.
- `labelsFromDetections` leaves out anything already covered, so asking twice
  never boxes a word twice. Everything found lands as ordinary labels, in one
  undo step, and the student is told to check them.
- Nothing about the picture or the answer is stored. The budget action is
  `diagramLabelDetection` (25 a day, 4 a minute), refunded if the call fails.

## Importing from Anki

An `.apkg` with image occlusion notes (Anki 23.10 and later) imports them as
diagrams alongside the ordinary cards
(`lib/study/import/anki-occlusion.ts`).

- Each cloze number becomes one label; shapes sharing a number become one label
  with several boxes. Rectangles, ellipses and polygons all carry over.
- `oi=1` becomes "Hide all labels". The header becomes the diagram's question,
  and *Back Extra* becomes each label's note.
- Anki never names what is under a box, so labels arrive covered and unnamed.
  They can be flipped straight away, and named later to be typed.
- Both media formats are read: the older JSON index and the newer
  zstd-compressed one. Some older builds wrote pixels rather than fractions;
  any value past 1.5 means the whole note is read as pixels.
- A note whose picture is missing from the package is counted and reported,
  with a hint to export again with *Include media* ticked. At most 200 diagrams
  come in per file.

## Offline

Diagram pictures are cached for offline study, since a diagram card without
its picture is useless.

- A few seconds after a study session loads, `keepCardPicturesForOffline`
  fetches the pictures of the session's soonest cards (at most 120) into the
  `jami-card-images-v1` cache, and drops cached pictures the session no longer
  needs. Each picture's download URL is remembered locally.
- The service worker (`public/sw.js`) tries the network for card pictures
  first, and serves the cached copy when the network fails.

## Data model

`Card.occlusion = { diagram, labelId }` or `{ diagram, groupId }`
(`lib/study/image-occlusion.ts`).

- `diagram.cardStyle` is `"whole"` for one card, or absent for a card per label
  (every diagram saved before the choice). `groupsForCardStyle` and
  `getDiagramTargets` derive the cards from it on every save, so what is stored
  always matches the cards that exist.

- Each card carries a copy of the whole diagram, not a reference to it. Anything
  that already handles cards (offline study, saved sessions, moving decks, the
  answer-check route) then handles diagram cards with no extra read.
- `card.back` is the label's words (possibly empty), or a group's words joined
  with "; ". `card.front` is the diagram's optional question, shared by all its
  labels.
- A shape is a rectangle, an ellipse or a polygon. Positions are fractions of
  the picture; a polygon's points are fractions of its own box, so it moves and
  resizes with the box. A label's line has a tip and an optional bend.
- The picture is a normal card image under `users/{uid}/cardImages/`, so the
  existing Storage rule covers it. Several diagrams can share one picture
  (saved by the former *Label again*). A picture is deleted only when no card on any diagram still
  uses it (`isPictureUsedElsewhere`).
- **Invariant:** a diagram's labels and groups are exactly those that still have
  a card. `releaseDiagramLabels` (`services/study/image-occlusion.ts`) runs
  after every delete path (single, bulk, deck delete). It removes the deleted
  labels from the remaining cards, drops them from groups, deletes a group card
  left with fewer than two labels, and frees the picture when nothing uses it.
- **Saving** (`saveDiagram`) uploads the picture first, then writes every card
  in one batch. A label or group keeps its card, and so its review history,
  however its box or words change (`planDiagramSave`). If the write fails, the
  upload is removed. If it succeeds, any replaced picture is removed.
- The content hash includes the diagram, so a saved exercise goes stale when a
  neighbouring box or label changes.
- **Mix-up evidence:** a flashcard review event may carry `confusedWithLabelId`,
  an id and nothing else, and only when the answer was wrong. `firestore.rules`
  enforces both (at most 64 characters, only with `correct == false`).
  `loadDiagramConfusionEvents` reads a deck's mix-ups for *Your mix-ups*, as
  ids and times only, with the `cardId` + `confusedWithLabelId` index in
  `firestore.indexes.json` (deployed).

Limits: 60 labels, 12 groups and 6 boxes per label per diagram; 64 points per
outline; 120 characters per label, 60 per accepted answer, 80 per group name
and 300 per note.

## Out of scope

- Running label detection, or any other reading of the picture, in the
  background. It runs only when the student asks, and keeps nothing.
- Exporting as text: diagram cards are left out of the deck's TSV/CSV export,
  with a message explaining why.
- Exporting diagrams back to Anki.
