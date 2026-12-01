# ARCHITECTURE.md — 48-Hour Exam Cram & Reviewer Site (GitHub Pages)

## 1. Project Overview & Goal
Build a zero-build, single-page static web application hosted on **GitHub Pages** for rapid 48-hour exam cramming across 5–6 subjects. 
- **Workflow Model:** The AI agent acts as both the **site builder** and the **content ingestion pipeline**. As the user feeds handouts (PDFs, text, slides, or images) in subsequent prompts, the agent extracts high-yield exam items, asks for the subject name, writes structured JSON data files into `/data/`, and registers the subject in `/data/manifest.json`.
- **Constraint:** Must run purely on static hosting (`index.html`, CSS, ES6+ Vanilla JS, JSON) with zero backend servers, zero build steps (`npm` not required to deploy), and full offline/mobile responsiveness for fast phone/desktop reviewing before exams.

---

## 2. Agent Execution Protocol (CRITICAL — Follow Every Turn)

When executing in Antigravity Orchestral Mode (Neon), follow this exact state machine:

### Phase A: Initial Scaffolding (Turn 1)
1. Create the complete static web application (`index.html`, `styles.css`, `app.js`, and empty `data/manifest.json`).
2. Ensure the UI works immediately even when `data/manifest.json` has `0` subjects (show a clean empty state).
3. Once scaffolding is verified, **STOP and prompt the user**:
   > *"Site scaffold is ready for GitHub Pages. Please upload or paste your first handout(s) (single or multiple files) and tell me what subject they belong to—or drop the files first and I will ask for the subject name."*

### Phase B: Iterative Handout Ingestion Loop (Turns 2..N)
Whenever the user provides handout files or text:
1. **Subject Identification:** 
   - If the user did **not** specify the subject name in the prompt, **PAUSE file generation** and ask: *"What subject should I file these handout(s) under?"*
   - If the user **did** specify the subject name (or answered the prompt), check `data/manifest.json`:
     - If the subject already exists, **append/merge** new cards and keywords into that subject's existing JSON file (avoiding duplicates).
     - If it is a new subject, generate a URL-safe slug (e.g., `software-engineering.json`), create the JSON file, and add the entry to `data/manifest.json`.
2. **Content Extraction Rules (Exam-Optimized):**
   - **Anki Mode (`flashcards`):** Generate concise, atomic Q&A cards targeting definitions, enumerations, distinctions ("X vs Y"), processes, and likely multiple-choice / short-essay traps. Keep answers punchy (1–3 sentences or tight bullet points) for 45-second recall speed.
   - **Keyword Mode (`keywords`):** Extract high-yield terms, acronyms, formulas, laws/principles, and must-know facts grouped by topic/lecture. Highlight critical distinguishing phrases in **bold** so the user can skim a whole subject in 3 minutes right before entering the exam room.
   - **Mock Exam Mode (`mockExam`):** Generate 25–30 high-yield multiple-choice questions per subject strictly grounded in the subject's `flashcards` and `keywords` (never invent concepts outside the handouts). Cover all 7 exam formats (8 `type` values):
     1. **Negative (`not_true`):** *"Which of the following is NOT [statement/characteristic/rule]?"*
     2. **Analogy (`analogy`):** *"`Object 1 :: Object 2 :: Object 3 :: _____`"* (conceptual/functional relationships from the handouts).
     3. **Positive (`is_true`):** *"Which of the following IS [statement/true about X]?"*
     4. **Odd-One-Out & Inverse (`odd_one_out` / `belongs_to`):** *"Which does NOT belong in the following?"* and *"Which of the following BELONGS to [category/group]?"*
     5. **Handout Statement → Keyword (`statement_to_keyword`):** Give a handout definition/description and ask which term matches it.
     6. **Two-Statement Evaluation (`two_statements`):** *"Which statement is correct?"* with `"statements": ["Statement I...", "Statement II..."]` and the 4 standard choices (`Only Statement I is correct`, `Only Statement II is correct`, `Both Statement I and II are correct`, `Neither Statement I nor II is correct`), varying `answerIndex` across `0`–`3`.
     7. **Process / Sequence Order (`process_order`):** *"Which process/step comes first (or next / before X)?"*
3. **Loop Continuation Prompt:**
   - After updating the JSON files, confirm the count of flashcards, keywords, and mock exam questions added for that subject, and **always end with**:
     > *"Added **[Subject Name]** ([X] flashcards, [Y] keywords, [Z] mock exam questions). Send the next handout(s) whenever you're ready, or say **'I'm done'** / **'that's all'** once all subjects are uploaded."*

### Phase C: Finalization
When the user says they are done or have given everything:
1. Validate `data/manifest.json` and all `/data/*.json` files for valid JSON syntax, matching `cardCount`/`keywordCount`/`examCount`, valid `answerIndex` bounds (`0`–`3`), and relative pathing (must use `./data/...` so GitHub Pages subpath hosting `username.github.io/repo-name/` never 404s).
2. Output a concise summary of all subjects, total card/keyword/exam counts, and quick `git add . && git commit -m "Update exam reviewer" && git push` instructions.

---

## 3. Directory & File Structure

```text
/
├── index.html              # Single-page app entry point (GitHub Pages root)
├── styles.css              # Dark/light cram-friendly UI, 3D card flip, exam UI, responsive layout
├── app.js                  # State management, routing, Anki cram engine, keywords, mock exam simulator
├── architecture.md         # This specification
└── data/
    ├── manifest.json       # Registry of all added subjects
    └── <subject-slug>.json # Individual subject dataset (e.g., data/networks.json)
```

---

## 4. Data Schemas

### `data/manifest.json`
```json
{
  "lastUpdated": "2026-12-01T21:00:00Z",
  "subjects": [
    {
      "id": "object-oriented-programming",
      "name": "Object-Oriented Programming",
      "file": "./data/object-oriented-programming.json",
      "cardCount": 24,
      "keywordCount": 18,
      "examCount": 28,
      "sources": ["Week1-4_Handout.pdf", "Midterm_Notes.pdf"]
    }
  ]
}
```

### `data/<subject-slug>.json` — `mockExam` Entry Schema
```json
{
  "id": "softwen1-exam-001",
  "topic": "Topic Name",
  "type": "not_true | analogy | is_true | odd_one_out | belongs_to | statement_to_keyword | two_statements | process_order",
  "question": "Question prompt text (supports markdown)",
  "statements": ["Statement I text...", "Statement II text..."],
  "choices": ["Option A", "Option B", "Option C", "Option D"],
  "answerIndex": 0,
  "explanation": "Concise 1–2 sentence explanation of why the answer is correct."
}
```
*(Omit `statements` for non-`two_statements` questions; keep all 4 choices plausible and unambiguous.)*

---

## 5. Frontend UI & Feature Specifications
5.1 Navigation & Subject Selector
Top Bar: App title, Subject Dropdown / Pill Selector (loaded dynamically from `./data/manifest.json`), and a Mode Switcher (`Anki` | `Keywords` | `Mock Exam`).

URL Hash Sync: Sync selected subject and mode to `window.location.hash` (e.g., `#subject=oop&mode=anki`, `#subject=oop&mode=keywords`, `#subject=oop&mode=exam`) so refreshing on mobile keeps the user's exact spot.

Relative Paths Only: Fetch all JSON using `./data/manifest.json` (never `/data/...`) to guarantee compatibility with GitHub Pages project repositories.

5.2 Mode 1: Anki Mode (48-Hour Cram Engine)
Card UI: Clean, high-contrast flashcard with smooth CSS 3D flip animation, topic badge, optional hint toggle, and progress bar (Card X of Y + mastery breakdown).

48-Hour Cram Spaced Repetition (localStorage):

Store progress per card ID in `localStorage` (`cram_progress_<subjectId>`).

4 Rating Buttons after flipping:

Again (re-queues card 3 positions later in current session)

Hard (re-queues near end of session)

Good (marks reviewed; lowers priority)

Easy (marks mastered; hides unless "Study All" is toggled)

Session Controls:

Shuffle Deck button

Filter by Topic dropdown

Study Missed / Unmastered Only toggle

Reset Subject Progress button

Keyboard Shortcuts (Desktop): `Space` / `Enter` to flip; `1`, `2`, `3`, `4` for Again, Hard, Good, Easy; `H` for hint.

Touch Support (Mobile): Tap card to flip; large thumb-friendly rating buttons pinned at bottom.

5.3 Mode 2: Keyword & High-Yield Cheat Sheet Mode
Purpose: Fast pre-exam scanning of definitions, key terms, formulas, and trap distinctions without flipping cards.

Features:

Live Instant Search: Filter terms, definitions, and exam tips in real time as the user types.

Topic Jump Pills / Accordion: Collapse/expand individual lecture topics or jump directly to a topic.

Blur / Self-Test Toggle (Hide Definitions): One-click toggle that blurs definitions so the user can visually quiz themselves down the keyword list and click/tap individual items to reveal.

Highlight / Flag Important: Allow starring/pinning high-risk terms (`localStorage`) with a "Show Flagged Only" filter for the final 10-minute hallway cram.

5.4 Mode 3: Mock Exam Simulator
Purpose: Realistic multiple-choice exam simulation and rapid mistake-driven cramming across all 7 question formats.

Features:

Pre-Exam Setup Lobby: Topic Filter, Question Count (`10` / `20` / `All`), Feedback Mode (*Instant Feedback* vs. *Exam Mode*), Shuffle Questions & Choices toggle (preserving canonical I/II/Both/Neither choice order on `two_statements`), and optional Countdown Timer (`Off`, `Auto 1m/Q`, `10m`, `15m`, `20m`, `30m`).

Per-Subject History (`localStorage`): Persist best score, last score, attempt count, and last missed question IDs under `cram_exam_<subjectId>`.

Active Exam Card: Question number, Topic badge, color-coded Question-Format badge (`NOT`, `Analogy`, `IS True`, `Odd One Out`, `Belongs To`, `Term Match`, `I & II`, `Process Order`), Markdown-formatted stem (with analogy callouts and dedicated Statement I / II block), and 4 tappable options (`A`–`D`).

Keyboard Shortcuts (Desktop): `A`–`D` or `1`–`4` to select an option; `Enter` / `→` for next/submit; `←` for previous.

Results & Review Screen: Score & percentage, accuracy breakdowns by Topic and by Question Format (sorted weakest-first), filterable answer review (`All` / `Missed` / `Correct`) with explanations for every question, and a **"Retake Missed Only"** button.

Empty State: Gracefully handles subjects with `0` mock exam questions with direct links back to Anki and Keywords.

5.5 Visual Design & Ergonomics
Default Dark Mode (easy on the eyes during late-night cramming) with a Light Mode toggle.

Clean sans-serif typography (Inter / system UI stack) + monospace font for code snippets, timers, or formulas.

Lightweight Markdown/inline formatting parser in `app.js` supporting `**bold**`, `` `code` ``, and bullet lists inside flashcard answers, keyword definitions, and mock exam prompts/explanations.
