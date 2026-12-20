# The pick page

The standard way to ask the owner to choose a look or a sound (the owner, 2026-12-20: "I
actually love how you've done the redesign allowing me to tap what I like and copy my
answers"). One private page: every question shows today and each option side by side, the
owner taps a pick, adds a note where they want a change, presses **Copy my picks** and
pastes the text in the chat. Nothing is built before that.

Use it for every such choice: a redesign round, one look question on an issue, the look
questions a sprint or a research run held back. Several open questions go on **one** page.
The comparison page (`comparison-page.md`) is for exploring one area deeply; when its
directions are ready to choose between, the choice itself is made here, with each direction
as an option (`kind: 'live'` plays its page inside the question).

The page is `scripts/picks-page.html`; `scripts/picks.mjs` makes, checks, packs and reads it
back. Never write a new page by hand: what went wrong on the first one is fixed and tested
in this one.

## The steps

1. `node <scripts>/picks.mjs new <archive>/<date>-<round>`: copies the page in and writes a
   sample `data.js` (an existing `data.js` is never overwritten).
2. Make the pictures from the **real product** with the option laid over it, into `kit/`.
   Keep the scripts and each option's exact code in the round's `scripts/` folder: the build
   starts from them, and a passed-over option can be put back later.
3. Write the questions in `data.js`.
4. `node <scripts>/picks.mjs check <dir> --shots <scratch folder>`: every file exists, and at
   desktop and phone every tab, view, picture and clip works, a real click on a pick stays,
   and the copied text holds every answer. Then **look** at the screenshots: the check
   cannot tell that a caption is wrong or a picture shows the wrong state.
5. `node <scripts>/picks.mjs pack <dir> <scratch folder>` and publish the files it lists as a
   private artifact. Give the link and which tab to open. Then stop and wait.
6. The owner pastes the answer. Save it to a file, then
   `node <scripts>/picks.mjs record <dir> <picks.txt> <out>`: one comment per question and the
   table for `DECISIONS.md`. It posts nothing. Read every one with a note before posting.

## The questions (`data.js`)

`PAGE`: `title`, `intro`, `key` (required; where the browser keeps the answers: **never
change it once the page is out**, or the owner's picks vanish), `issues` (the issues URL, so a
number links), `who` (whose recommendation, "Claude" by default), `scheme`, `theme`, `fonts`
(the product's own look), `also` (files live mock-ups load). `TABS`: `{ id, name, lead, items }`,
grouped by area, about five to ten questions each. An item:

| Field | What |
|---|---|
| `id` | A string: the issue number, or a short code. |
| `name`, `ask` | What it is; the problem or the question, in one sentence. |
| `today` | What is there now, in a few words. Always first. Leave it out only for something new, with `skip: true` (the owner may answer "skip"). |
| `options` | `{ key: 'a', name, text, pick }`. Two or three. `pick: true` on the one you would take; on none when you would keep today. `ref: true` marks a picture shown only for comparison. |
| `views` | `{ key, name, kind, w, h }`: desktop, phone, another state. `kind` is `image` (default), `video`, `sound` or `live`. |
| `why`, `risk` | Why you would take it, in one line; what could go wrong with it, honestly. |
| `extra` | A small second question on the same item: `{ name, options, pick }`. |
| `only`, `across`, `todayFile` | Which options a view has; how many stand side by side; today's live page. |

Files: `kit/<id>-<today, a or b>-<view>` with `.webp` for an image, `.mp4` and `-still.webp` for a
video, `.mp3` and `-wave.webp` for a sound; a live mock-up is `<id>-<key>.html`, or `file`. With
no views, the `-<view>` part is left out.

## What made it work

- **The same views for every option, today included**, taken at the same moment with the same
  data. Wait until everything has loaded: one "today" was once taken before a part of the
  picture had arrived, and the option beside it looked better for that alone.
- **Change only what the question is about.** One option once made the buttons bigger along
  with the change it was showing; the owner liked the change and had to ask for the size back.
  Measure the parts that should not move against today.
- **Anything that moves is a video**, and a question about a moment shows both outcomes. A
  still of a moving thing gets the answer "make videos of it and I will decide".
- **One recommended option, with one line of why.** If your own pictures change your mind,
  change the recommendation before publishing.
- **Short, plain words.** The owner reads it on a phone, often forty questions in a row.
- **Phone first for the controls**: large tap targets, nothing hidden behind the bottom bar.

## Reading the answer

- The note outranks the letter: "A but keep the buttons the same size" is a new option A.
  Quote the note in the record, redo the mock-up, and say it is redone.
- **No pick, or "skip this for now, make videos"**: still open. Never record it as decided.
- **"Keep today for now, might come back to this"**: parked, not closed. It goes to the later
  milestone and waits.
- An issue with an older comment that starts with "Decided:" can be sent back to the ready
  column by a board tidy. When a new answer replaces it, edit that first word.
- Every option passed over goes in `DECISIONS.md` with its picture and its code, including a
  recommendation of yours that the owner overrode.

A follow-up goes to **the same link**: the open questions move to a first tab called "Waiting
for you", the answered ones keep their tabs, and the picks already made are still there.
