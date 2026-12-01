/**
 * CramWeb — 48-Hour Exam Cram & Reviewer Engine
 * Zero-build Vanilla ES6+ | Relative ./data/ pathing for GitHub Pages
 */

(() => {
  "use strict";

  const MANIFEST_URL = "./data/manifest.json";
  const THEME_STORAGE_KEY = "cramweb_theme";
  const PROGRESS_PREFIX = "cram_progress_";
  const FLAGS_PREFIX = "cram_flags_";

  const state = {
    manifest: null,
    subjects: [],
    currentSubjectId: null,
    currentSubjectData: null,
    mode: "anki", // 'anki' | 'keywords'
    cache: new Map(),

    // Anki session state
    anki: {
      topic: "all",
      unmasteredOnly: true,
      queue: [],
      initialTotal: 0,
      completedInSession: 0,
      isFlipped: false,
      hintVisible: false,
      progress: {}, // { [cardId]: { status, reps, lapses, lastReviewed } }
    },

    // Keyword cheat-sheet state
    keywords: {
      search: "",
      blurMode: false,
      flaggedOnly: false,
      collapsedTopics: new Set(),
      revealedIds: new Set(),
      flags: new Set(),
    },
  };

  // DOM References
  const el = {
    html: document.documentElement,
    subjectMetaSub: document.getElementById("subject-meta-sub"),
    subjectSelect: document.getElementById("subject-select"),
    subjectPillsBar: document.getElementById("subject-pills-bar"),
    subjectPillsList: document.getElementById("subject-pills-list"),
    modeAnkiBtn: document.getElementById("mode-anki-btn"),
    modeKeywordsBtn: document.getElementById("mode-keywords-btn"),
    themeToggleBtn: document.getElementById("theme-toggle-btn"),

    viewLoading: document.getElementById("view-loading"),
    viewEmpty: document.getElementById("view-empty"),
    viewError: document.getElementById("view-error"),
    errorMessage: document.getElementById("error-message"),
    retryLoadBtn: document.getElementById("retry-load-btn"),
    viewAnki: document.getElementById("view-anki"),
    viewKeywords: document.getElementById("view-keywords"),

    // Anki controls
    ankiTopicFilter: document.getElementById("anki-topic-filter"),
    ankiUnmasteredToggle: document.getElementById("anki-unmastered-toggle"),
    ankiShuffleBtn: document.getElementById("anki-shuffle-btn"),
    ankiResetBtn: document.getElementById("anki-reset-btn"),
    ankiCounter: document.getElementById("anki-counter"),
    statMastered: document.getElementById("stat-mastered"),
    statGood: document.getElementById("stat-good"),
    statLearning: document.getElementById("stat-learning"),
    statNew: document.getElementById("stat-new"),
    ankiProgressBar: document.getElementById("anki-progress-bar"),
    progSegMastered: document.getElementById("prog-seg-mastered"),
    progSegGood: document.getElementById("prog-seg-good"),
    progSegLearning: document.getElementById("prog-seg-learning"),

    ankiStage: document.getElementById("anki-stage"),
    flashcard: document.getElementById("flashcard"),
    cardTopicFront: document.getElementById("card-topic-front"),
    cardTopicBack: document.getElementById("card-topic-back"),
    cardStatusBadge: document.getElementById("card-status-badge"),
    cardQuestion: document.getElementById("card-question"),
    cardQuestionRecap: document.getElementById("card-question-recap"),
    cardAnswer: document.getElementById("card-answer"),
    cardHintBox: document.getElementById("card-hint-box"),
    cardHintText: document.getElementById("card-hint-text"),
    cardHintBtn: document.getElementById("card-hint-btn"),
    flipCardBtn: document.getElementById("flip-card-btn"),
    ratingButtons: document.getElementById("rating-buttons"),

    ankiComplete: document.getElementById("anki-complete"),
    completeTitle: document.getElementById("complete-title"),
    completeDesc: document.getElementById("complete-desc"),
    completeStudyAllBtn: document.getElementById("complete-study-all-btn"),
    completeRestartBtn: document.getElementById("complete-restart-btn"),
    completeToKeywordsBtn: document.getElementById("complete-to-keywords-btn"),

    // Keyword controls
    kwSearchInput: document.getElementById("kw-search-input"),
    kwSearchClear: document.getElementById("kw-search-clear"),
    kwBlurToggle: document.getElementById("kw-blur-toggle"),
    kwFlaggedToggle: document.getElementById("kw-flagged-toggle"),
    kwFlaggedCount: document.getElementById("kw-flagged-count"),
    kwToggleAllBtn: document.getElementById("kw-toggle-all-btn"),
    kwTopicPills: document.getElementById("kw-topic-pills"),
    kwResultCount: document.getElementById("kw-result-count"),
    kwBlurHint: document.getElementById("kw-blur-hint"),
    kwAccordionList: document.getElementById("kw-accordion-list"),
    kwEmptyFilter: document.getElementById("kw-empty-filter"),
    kwEmptyFilterDesc: document.getElementById("kw-empty-filter-desc"),
    kwClearFiltersBtn: document.getElementById("kw-clear-filters-btn"),

    // Footer & Modal
    appFooter: document.getElementById("app-footer"),
    footerSources: document.getElementById("footer-sources"),
    footerUpdated: document.getElementById("footer-updated"),
    confirmModal: document.getElementById("confirm-modal"),
    confirmCancelBtn: document.getElementById("confirm-cancel-btn"),
    confirmOkBtn: document.getElementById("confirm-ok-btn"),
  };

  /* ========================================================================
     1. Utilities: Markdown Parser, Path Normalization, Storage, Hash Sync
     ======================================================================== */

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /**
   * Lightweight, XSS-safe Markdown parser supporting:
   * - **bold**
   * - `inline code`
   * - Bullet lists (- or * at start of line)
   * - Multi-paragraph text & line breaks
   */
  function parseInlineMarkdown(escapedText) {
    // Protect inline code spans first so ** inside `code` stays literal
    const codeTokens = [];
    let result = escapedText.replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${code}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });

    // Bold **text**
    result = result.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");

    // Restore code spans
    result = result.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)]);
    return result;
  }

  function renderMarkdown(rawText) {
    if (!rawText) return "";
    const escaped = escapeHtml(rawText).replace(/\r\n/g, "\n");
    const lines = escaped.split("\n");
    const blocks = [];
    let listItems = [];
    let paragraphLines = [];

    const flushList = () => {
      if (listItems.length > 0) {
        blocks.push(`<ul>${listItems.map((item) => `<li>${parseInlineMarkdown(item)}</li>`).join("")}</ul>`);
        listItems = [];
      }
    };

    const flushParagraph = () => {
      if (paragraphLines.length > 0) {
        blocks.push(`<p>${paragraphLines.map((line) => parseInlineMarkdown(line)).join("<br>")}</p>`);
        paragraphLines = [];
      }
    };

    for (const line of lines) {
      const trimmed = line.trim();
      const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      if (bulletMatch) {
        flushParagraph();
        listItems.push(bulletMatch[1]);
      } else if (trimmed === "") {
        flushList();
        flushParagraph();
      } else {
        flushList();
        paragraphLines.push(trimmed);
      }
    }

    flushList();
    flushParagraph();
    return blocks.join("");
  }

  function normalizeRelativeDataPath(filePath) {
    if (!filePath) return "";
    if (/^https?:\/\//i.test(filePath)) return filePath;
    if (filePath.startsWith("./")) return filePath;
    if (filePath.startsWith("/")) return `.${filePath}`;
    return `./${filePath}`;
  }

  function slugify(str) {
    return String(str || "topic")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function safeReadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function safeWriteJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota / private browsing errors
    }
  }

  function parseHash() {
    const raw = window.location.hash.replace(/^#/, "");
    const params = new URLSearchParams(raw);
    const subject = params.get("subject") || "";
    const mode = params.get("mode") === "keywords" ? "keywords" : "anki";
    return { subject, mode };
  }

  function syncHash(replace = false) {
    if (!state.currentSubjectId) return;
    const nextHash = `#subject=${encodeURIComponent(state.currentSubjectId)}&mode=${encodeURIComponent(state.mode)}`;
    if (window.location.hash === nextHash) return;
    if (replace && window.history && window.history.replaceState) {
      window.history.replaceState(null, "", nextHash);
    } else {
      window.location.hash = nextHash;
    }
  }

  /* ========================================================================
     2. Theme Management (Default Dark Mode)
     ======================================================================== */

  function initTheme() {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    const theme = saved === "light" ? "light" : "dark";
    applyTheme(theme);
  }

  function applyTheme(theme) {
    el.html.setAttribute("data-theme", theme);
    el.themeToggleBtn.setAttribute(
      "aria-label",
      theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
    );
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }

  function toggleTheme() {
    const current = el.html.getAttribute("data-theme") || "dark";
    applyTheme(current === "dark" ? "light" : "dark");
  }

  /* ========================================================================
     3. Data Normalization & Loading
     ======================================================================== */

  function normalizeSubjectData(raw, subjectMeta) {
    const rawCards = Array.isArray(raw.flashcards) ? raw.flashcards : [];
    const flashcards = rawCards.map((card, idx) => ({
      id: card.id || `${subjectMeta.id}-card-${idx + 1}`,
      topic: card.topic || "General",
      question: card.question || "",
      answer: card.answer || "",
      hint: card.hint || "",
    }));

    // Support flat keywords array OR grouped [{ topic, items: [...] }]
    const rawKeywords = Array.isArray(raw.keywords) ? raw.keywords : [];
    const keywords = [];
    rawKeywords.forEach((entry, idx) => {
      if (entry && Array.isArray(entry.items)) {
        const groupTopic = entry.topic || "General";
        entry.items.forEach((item, subIdx) => {
          keywords.push({
            id: item.id || `${subjectMeta.id}-kw-${idx + 1}-${subIdx + 1}`,
            topic: item.topic || groupTopic,
            term: item.term || "",
            definition: item.definition || "",
            examTip: item.examTip || item.tip || "",
          });
        });
      } else if (entry) {
        keywords.push({
          id: entry.id || `${subjectMeta.id}-kw-${idx + 1}`,
          topic: entry.topic || "General",
          term: entry.term || "",
          definition: entry.definition || "",
          examTip: entry.examTip || entry.tip || "",
        });
      }
    });

    return {
      id: raw.id || subjectMeta.id,
      name: raw.name || subjectMeta.name,
      lastUpdated: raw.lastUpdated || state.manifest?.lastUpdated || "",
      sources: Array.isArray(raw.sources)
        ? raw.sources
        : Array.isArray(subjectMeta.sources)
        ? subjectMeta.sources
        : [],
      flashcards,
      keywords,
    };
  }

  function showTopLevelView(viewName) {
    el.viewLoading.hidden = viewName !== "loading";
    el.viewEmpty.hidden = viewName !== "empty";
    el.viewError.hidden = viewName !== "error";
    el.viewAnki.hidden = viewName !== "anki";
    el.viewKeywords.hidden = viewName !== "keywords";
  }

  async function loadManifest() {
    showTopLevelView("loading");
    try {
      const response = await fetch(MANIFEST_URL, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} while fetching ${MANIFEST_URL}`);
      }
      const manifest = await response.json();
      state.manifest = manifest;
      state.subjects = Array.isArray(manifest.subjects) ? manifest.subjects : [];

      renderSubjectSelectors();

      if (state.subjects.length === 0) {
        el.subjectMetaSub.textContent = "Ready for handouts";
        el.appFooter.hidden = true;
        showTopLevelView("empty");
        return;
      }

      const { subject: hashSubject, mode: hashMode } = parseHash();
      state.mode = hashMode;
      updateModeButtons();

      const matched = state.subjects.find((s) => s.id === hashSubject);
      const initialId = matched ? matched.id : state.subjects[0].id;
      await selectSubject(initialId, { replaceHash: true });
    } catch (err) {
      el.errorMessage.innerHTML =
        `Unable to load <code>./data/manifest.json</code> (${escapeHtml(err.message)}). ` +
        `If previewing locally, serve this folder over HTTP (e.g. GitHub Pages or a local static server).`;
      showTopLevelView("error");
    }
  }

  function renderSubjectSelectors() {
    el.subjectSelect.innerHTML = "";
    el.subjectPillsList.innerHTML = "";

    if (state.subjects.length === 0) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "No subjects yet";
      el.subjectSelect.appendChild(opt);
      el.subjectSelect.disabled = true;
      el.subjectPillsBar.hidden = true;
      return;
    }

    el.subjectSelect.disabled = false;
    state.subjects.forEach((subj) => {
      const opt = document.createElement("option");
      opt.value = subj.id;
      const counts =
        typeof subj.cardCount === "number" ? ` (${subj.cardCount} cards)` : "";
      opt.textContent = `${subj.name}${counts}`;
      el.subjectSelect.appendChild(opt);

      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "subject-pill";
      pill.dataset.subjectId = subj.id;
      pill.textContent = subj.name;
      pill.addEventListener("click", () => selectSubject(subj.id));
      el.subjectPillsList.appendChild(pill);
    });

    el.subjectPillsBar.hidden = state.subjects.length < 2;
  }

  async function selectSubject(subjectId, options = {}) {
    const subjectMeta = state.subjects.find((s) => s.id === subjectId);
    if (!subjectMeta) return;

    state.currentSubjectId = subjectId;
    el.subjectSelect.value = subjectId;

    // Highlight active pill
    el.subjectPillsList.querySelectorAll(".subject-pill").forEach((pill) => {
      pill.classList.toggle("is-active", pill.dataset.subjectId === subjectId);
    });

    syncHash(Boolean(options.replaceHash));

    if (state.cache.has(subjectId)) {
      activateSubjectData(state.cache.get(subjectId));
      return;
    }

    showTopLevelView("loading");
    try {
      const fileUrl = normalizeRelativeDataPath(subjectMeta.file);
      const response = await fetch(fileUrl, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} while fetching ${fileUrl}`);
      }
      const raw = await response.json();
      const normalized = normalizeSubjectData(raw, subjectMeta);
      state.cache.set(subjectId, normalized);
      activateSubjectData(normalized);
    } catch (err) {
      el.errorMessage.textContent = `Could not load ${subjectMeta.name}: ${err.message}`;
      showTopLevelView("error");
    }
  }

  function activateSubjectData(data) {
    state.currentSubjectData = data;
    el.subjectMetaSub.textContent = `${data.flashcards.length} cards · ${data.keywords.length} keywords`;

    // Load per-subject localStorage state
    state.anki.progress = safeReadJSON(`${PROGRESS_PREFIX}${data.id}`, {});
    state.anki.topic = "all";
    state.anki.isFlipped = false;
    state.anki.hintVisible = false;

    const savedFlags = safeReadJSON(`${FLAGS_PREFIX}${data.id}`, []);
    state.keywords.flags = new Set(Array.isArray(savedFlags) ? savedFlags : []);
    state.keywords.search = "";
    state.keywords.collapsedTopics.clear();
    state.keywords.revealedIds.clear();
    el.kwSearchInput.value = "";
    el.kwSearchClear.hidden = true;

    populateAnkiTopicFilter();
    buildAnkiQueue();
    renderKeywordsView();
    renderFooter(data);
    renderActiveMode();
  }

  function renderFooter(data) {
    const hasSources = data.sources && data.sources.length > 0;
    const hasUpdated = Boolean(data.lastUpdated);
    if (!hasSources && !hasUpdated) {
      el.appFooter.hidden = true;
      return;
    }
    el.footerSources.textContent = hasSources
      ? `Sources: ${data.sources.join(", ")}`
      : "";
    if (hasUpdated) {
      const date = new Date(data.lastUpdated);
      el.footerUpdated.textContent = Number.isNaN(date.getTime())
        ? `Updated: ${data.lastUpdated}`
        : `Updated: ${date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
    } else {
      el.footerUpdated.textContent = "";
    }
    el.appFooter.hidden = false;
  }

  function setMode(mode) {
    if (mode !== "anki" && mode !== "keywords") return;
    state.mode = mode;
    updateModeButtons();
    syncHash();
    if (state.currentSubjectData) {
      renderActiveMode();
    }
  }

  function updateModeButtons() {
    const isAnki = state.mode === "anki";
    el.modeAnkiBtn.classList.toggle("is-active", isAnki);
    el.modeAnkiBtn.setAttribute("aria-selected", String(isAnki));
    el.modeKeywordsBtn.classList.toggle("is-active", !isAnki);
    el.modeKeywordsBtn.setAttribute("aria-selected", String(!isAnki));
  }

  function renderActiveMode() {
    if (!state.currentSubjectData) return;
    showTopLevelView(state.mode);
    if (state.mode === "anki") {
      renderAnkiCard();
    } else {
      renderKeywordsView();
    }
  }

  /* ========================================================================
     4. Mode 1: Anki 48-Hour Cram Engine
     ======================================================================== */

  function getCardProgress(cardId) {
    return (
      state.anki.progress[cardId] || {
        status: "new",
        reps: 0,
        lapses: 0,
        lastReviewed: null,
      }
    );
  }

  function saveAnkiProgress() {
    if (!state.currentSubjectId) return;
    safeWriteJSON(`${PROGRESS_PREFIX}${state.currentSubjectId}`, state.anki.progress);
  }

  function populateAnkiTopicFilter() {
    const cards = state.currentSubjectData?.flashcards || [];
    const topics = [...new Set(cards.map((c) => c.topic))];
    el.ankiTopicFilter.innerHTML = `<option value="all">All Topics (${cards.length})</option>`;
    topics.forEach((topic) => {
      const count = cards.filter((c) => c.topic === topic).length;
      const opt = document.createElement("option");
      opt.value = topic;
      opt.textContent = `${topic} (${count})`;
      el.ankiTopicFilter.appendChild(opt);
    });
    el.ankiTopicFilter.value = state.anki.topic;
  }

  function getFilteredAnkiCards() {
    const cards = state.currentSubjectData?.flashcards || [];
    return state.anki.topic === "all"
      ? cards
      : cards.filter((c) => c.topic === state.anki.topic);
  }

  function buildAnkiQueue({ shuffle = false } = {}) {
    const pool = getFilteredAnkiCards();
    let eligible = state.anki.unmasteredOnly
      ? pool.filter((card) => getCardProgress(card.id).status !== "easy")
      : [...pool];

    // Priority order for 48-hour cramming: Again -> Hard -> New -> Good -> Easy
    const priority = { again: 0, hard: 1, new: 2, good: 3, easy: 4 };
    if (shuffle) {
      eligible = shuffleArray(eligible);
    } else {
      eligible.sort((a, b) => {
        const pa = priority[getCardProgress(a.id).status] ?? 2;
        const pb = priority[getCardProgress(b.id).status] ?? 2;
        return pa - pb;
      });
    }

    state.anki.queue = eligible;
    state.anki.initialTotal = eligible.length;
    state.anki.completedInSession = 0;
    state.anki.isFlipped = false;
    state.anki.hintVisible = false;

    renderAnkiStats();
    renderAnkiCard();
  }

  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function renderAnkiStats() {
    const pool = getFilteredAnkiCards();
    const total = pool.length;
    let mastered = 0;
    let good = 0;
    let learning = 0;
    let fresh = 0;

    pool.forEach((card) => {
      const status = getCardProgress(card.id).status;
      if (status === "easy") mastered++;
      else if (status === "good") good++;
      else if (status === "again" || status === "hard") learning++;
      else fresh++;
    });

    el.statMastered.textContent = String(mastered);
    el.statGood.textContent = String(good);
    el.statLearning.textContent = String(learning);
    el.statNew.textContent = String(fresh);

    const pct = (n) => (total > 0 ? `${(n / total) * 100}%` : "0%");
    el.progSegMastered.style.width = pct(mastered);
    el.progSegGood.style.width = pct(good);
    el.progSegLearning.style.width = pct(learning);
    el.ankiProgressBar.setAttribute(
      "aria-valuenow",
      total > 0 ? String(Math.round(((mastered + good) / total) * 100)) : "0"
    );

    const remaining = state.anki.queue.length;
    if (remaining === 0) {
      el.ankiCounter.textContent =
        total === 0 ? "No flashcards in this subject" : `Queue cleared (${total} total)`;
    } else {
      const currentNum = Math.min(state.anki.completedInSession + 1, state.anki.initialTotal);
      el.ankiCounter.textContent = `Card ${currentNum} of ${state.anki.initialTotal} · ${remaining} left`;
    }
  }

  function renderAnkiCard() {
    renderAnkiStats();
    const currentCard = state.anki.queue[0];

    if (!currentCard) {
      el.ankiStage.hidden = true;
      el.ankiComplete.hidden = false;
      const pool = getFilteredAnkiCards();
      if (pool.length === 0) {
        el.completeTitle.textContent = "No flashcards yet";
        el.completeDesc.textContent = "This subject does not have any flashcards in the selected topic.";
        el.completeStudyAllBtn.hidden = true;
        el.completeRestartBtn.hidden = true;
      } else if (state.anki.unmasteredOnly) {
        el.completeTitle.textContent = "All unmastered cards cleared!";
        el.completeDesc.textContent =
          "Every card in this filter is mastered or reviewed. Toggle Study All Cards to do a full pass.";
        el.completeStudyAllBtn.hidden = false;
        el.completeRestartBtn.hidden = false;
      } else {
        el.completeTitle.textContent = "Deck pass complete!";
        el.completeDesc.textContent = "Great pace. Rebuild the queue or jump to the Keyword Cheat Sheet.";
        el.completeStudyAllBtn.hidden = true;
        el.completeRestartBtn.hidden = false;
      }
      return;
    }

    el.ankiStage.hidden = false;
    el.ankiComplete.hidden = true;

    const prog = getCardProgress(currentCard.id);
    const statusLabels = {
      new: "New",
      again: "Missed",
      hard: "Hard",
      good: "Reviewed",
      easy: "Mastered",
    };

    el.cardTopicFront.textContent = currentCard.topic;
    el.cardTopicBack.textContent = currentCard.topic;
    el.cardStatusBadge.textContent = statusLabels[prog.status] || "New";
    el.cardStatusBadge.className = `status-badge status-${prog.status}`;

    el.cardQuestion.innerHTML = renderMarkdown(currentCard.question);
    el.cardQuestionRecap.innerHTML = renderMarkdown(currentCard.question);
    el.cardAnswer.innerHTML = renderMarkdown(currentCard.answer);

    // Optional Hint
    const hasHint = Boolean(currentCard.hint && currentCard.hint.trim());
    el.cardHintBtn.hidden = !hasHint;
    el.cardHintBox.hidden = !(hasHint && state.anki.hintVisible);
    if (hasHint) {
      el.cardHintText.innerHTML = parseInlineMarkdown(escapeHtml(currentCard.hint));
      el.cardHintBtn.querySelector("span").textContent = state.anki.hintVisible
        ? "Hide Hint"
        : "Show Hint";
    }

    // Flip state
    el.flashcard.classList.toggle("is-flipped", state.anki.isFlipped);
    el.flipCardBtn.hidden = state.anki.isFlipped;
    el.ratingButtons.hidden = !state.anki.isFlipped;
  }

  function flipAnkiCard(forceState) {
    if (!state.anki.queue.length) return;
    state.anki.isFlipped = typeof forceState === "boolean" ? forceState : !state.anki.isFlipped;
    el.flashcard.classList.toggle("is-flipped", state.anki.isFlipped);
    el.flipCardBtn.hidden = state.anki.isFlipped;
    el.ratingButtons.hidden = !state.anki.isFlipped;
  }

  function toggleHint() {
    const currentCard = state.anki.queue[0];
    if (!currentCard || !currentCard.hint || state.anki.isFlipped) return;
    state.anki.hintVisible = !state.anki.hintVisible;
    el.cardHintBox.hidden = !state.anki.hintVisible;
    el.cardHintBtn.querySelector("span").textContent = state.anki.hintVisible
      ? "Hide Hint"
      : "Show Hint";
  }

  function rateCurrentCard(rating) {
    const card = state.anki.queue.shift();
    if (!card) return;

    const prev = getCardProgress(card.id);
    state.anki.progress[card.id] = {
      status: rating,
      reps: prev.reps + 1,
      lapses: rating === "again" ? prev.lapses + 1 : prev.lapses,
      lastReviewed: new Date().toISOString(),
    };
    saveAnkiProgress();

    // 48-Hour Cram Queue Scheduling
    if (rating === "again") {
      // Re-queue 3 positions later in current session
      const insertIndex = Math.min(3, state.anki.queue.length);
      state.anki.queue.splice(insertIndex, 0, card);
    } else if (rating === "hard") {
      // Re-queue near the end of current session
      const insertIndex = Math.max(state.anki.queue.length - 1, 0);
      state.anki.queue.splice(insertIndex, 0, card);
    } else {
      // Good or Easy advances out of current queue
      state.anki.completedInSession++;
    }

    state.anki.isFlipped = false;
    state.anki.hintVisible = false;
    renderAnkiCard();
  }

  function resetCurrentSubjectProgress() {
    if (!state.currentSubjectId) return;
    state.anki.progress = {};
    try {
      localStorage.removeItem(`${PROGRESS_PREFIX}${state.currentSubjectId}`);
    } catch {
      // Ignore storage errors
    }
    buildAnkiQueue();
  }

  /* ========================================================================
     5. Mode 2: Keyword & High-Yield Cheat Sheet
     ======================================================================== */

  function saveKeywordFlags() {
    if (!state.currentSubjectId) return;
    safeWriteJSON(
      `${FLAGS_PREFIX}${state.currentSubjectId}`,
      Array.from(state.keywords.flags)
    );
  }

  function renderKeywordsView() {
    const allKeywords = state.currentSubjectData?.keywords || [];
    const query = state.keywords.search.trim().toLowerCase();
    const flaggedOnly = state.keywords.flaggedOnly;

    el.kwFlaggedCount.textContent = String(state.keywords.flags.size);
    el.kwBlurHint.hidden = !state.keywords.blurMode;
    el.kwAccordionList.classList.toggle("is-blur-mode", state.keywords.blurMode);

    const filtered = allKeywords.filter((item) => {
      if (flaggedOnly && !state.keywords.flags.has(item.id)) return false;
      if (!query) return true;
      const haystack = `${item.term} ${item.definition} ${item.examTip} ${item.topic}`.toLowerCase();
      return haystack.includes(query);
    });

    // Group by topic preserving original order
    const topicMap = new Map();
    filtered.forEach((item) => {
      if (!topicMap.has(item.topic)) topicMap.set(item.topic, []);
      topicMap.get(item.topic).push(item);
    });

    const topics = Array.from(topicMap.keys());
    el.kwResultCount.textContent =
      filtered.length === allKeywords.length
        ? `${filtered.length} terms across ${topics.length} ${topics.length === 1 ? "topic" : "topics"}`
        : `Showing ${filtered.length} of ${allKeywords.length} terms`;

    // Render Topic Jump Pills
    el.kwTopicPills.innerHTML = "";
    topics.forEach((topic) => {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "topic-jump-pill";
      pill.textContent = `${topic} (${topicMap.get(topic).length})`;
      pill.addEventListener("click", () => {
        state.keywords.collapsedTopics.delete(topic);
        const sectionId = `kw-topic-${slugify(topic)}`;
        const sectionEl = document.getElementById(sectionId);
        if (sectionEl) {
          sectionEl.classList.remove("is-collapsed");
          sectionEl.scrollIntoView({ behavior: "smooth", block: "start" });
        }
        updateCollapseAllButton(topics);
      });
      el.kwTopicPills.appendChild(pill);
    });
    el.kwTopicPills.hidden = topics.length === 0;

    // Empty filtered state
    if (filtered.length === 0) {
      el.kwAccordionList.innerHTML = "";
      el.kwEmptyFilter.hidden = false;
      el.kwEmptyFilterDesc.textContent =
        allKeywords.length === 0
          ? "No keywords have been added for this subject yet."
          : "Try clearing your search query or disabling Flagged Only.";
      el.kwClearFiltersBtn.hidden = allKeywords.length === 0;
      return;
    }

    el.kwEmptyFilter.hidden = true;
    const fragment = document.createDocumentFragment();

    topics.forEach((topic) => {
      const items = topicMap.get(topic);
      const isCollapsed = state.keywords.collapsedTopics.has(topic) && !query;

      const section = document.createElement("section");
      section.className = `kw-topic-section${isCollapsed ? " is-collapsed" : ""}`;
      section.id = `kw-topic-${slugify(topic)}`;

      const header = document.createElement("button");
      header.type = "button";
      header.className = "kw-topic-header";
      header.setAttribute("aria-expanded", String(!isCollapsed));
      header.innerHTML = `
        <div class="kw-topic-title-wrap">
          <h3 class="kw-topic-title">${escapeHtml(topic)}</h3>
          <span class="kw-topic-count">${items.length}</span>
        </div>
        <svg class="kw-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m6 9 6 6 6-6" />
        </svg>
      `;
      header.addEventListener("click", () => {
        const nowCollapsed = section.classList.toggle("is-collapsed");
        header.setAttribute("aria-expanded", String(!nowCollapsed));
        if (nowCollapsed) state.keywords.collapsedTopics.add(topic);
        else state.keywords.collapsedTopics.delete(topic);
        updateCollapseAllButton(topics);
      });

      const list = document.createElement("div");
      list.className = "kw-items-list";

      items.forEach((item) => {
        const isFlagged = state.keywords.flags.has(item.id);
        const isRevealed = state.keywords.revealedIds.has(item.id);

        const row = document.createElement("article");
        row.className = `kw-item${isFlagged ? " is-flagged" : ""}${isRevealed ? " is-revealed" : ""}`;
        row.dataset.keywordId = item.id;

        const termEl = document.createElement("div");
        termEl.className = "kw-term";
        termEl.innerHTML = parseInlineMarkdown(escapeHtml(item.term));

        const defWrap = document.createElement("div");
        defWrap.className = "kw-def-wrap";
        defWrap.innerHTML = renderMarkdown(item.definition);
        if (item.examTip) {
          const tipEl = document.createElement("div");
          tipEl.className = "kw-exam-tip";
          tipEl.innerHTML = `<span class="kw-exam-tip-label">Exam Tip:</span>${parseInlineMarkdown(
            escapeHtml(item.examTip)
          )}`;
          defWrap.appendChild(tipEl);
        }

        defWrap.addEventListener("click", () => {
          if (!state.keywords.blurMode) return;
          if (state.keywords.revealedIds.has(item.id)) {
            state.keywords.revealedIds.delete(item.id);
            row.classList.remove("is-revealed");
          } else {
            state.keywords.revealedIds.add(item.id);
            row.classList.add("is-revealed");
          }
        });

        const flagBtn = document.createElement("button");
        flagBtn.type = "button";
        flagBtn.className = `flag-btn${isFlagged ? " is-flagged" : ""}`;
        flagBtn.setAttribute("aria-pressed", String(isFlagged));
        flagBtn.setAttribute(
          "aria-label",
          isFlagged ? `Unflag ${item.term}` : `Flag ${item.term} as important`
        );
        flagBtn.title = isFlagged ? "Remove flag" : "Flag for hallway cram";
        flagBtn.innerHTML = `
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
          </svg>
        `;
        flagBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          if (state.keywords.flags.has(item.id)) {
            state.keywords.flags.delete(item.id);
          } else {
            state.keywords.flags.add(item.id);
          }
          saveKeywordFlags();
          renderKeywordsView();
        });

        row.appendChild(termEl);
        row.appendChild(defWrap);
        row.appendChild(flagBtn);
        list.appendChild(row);
      });

      section.appendChild(header);
      section.appendChild(list);
      fragment.appendChild(section);
    });

    el.kwAccordionList.innerHTML = "";
    el.kwAccordionList.appendChild(fragment);
    updateCollapseAllButton(topics);
  }

  function updateCollapseAllButton(topics) {
    if (!topics.length) return;
    const allCollapsed = topics.every((t) => state.keywords.collapsedTopics.has(t));
    el.kwToggleAllBtn.textContent = allCollapsed ? "Expand All" : "Collapse All";
  }

  /* ========================================================================
     6. Event Listeners & Keyboard Shortcuts
     ======================================================================== */

  function bindEvents() {
    el.themeToggleBtn.addEventListener("click", toggleTheme);
    el.retryLoadBtn.addEventListener("click", loadManifest);

    el.subjectSelect.addEventListener("change", (e) => {
      if (e.target.value) selectSubject(e.target.value);
    });

    el.modeAnkiBtn.addEventListener("click", () => setMode("anki"));
    el.modeKeywordsBtn.addEventListener("click", () => setMode("keywords"));

    // Hash change sync (Back/Forward/Manual URL edit)
    window.addEventListener("hashchange", () => {
      if (!state.subjects.length) return;
      const { subject, mode } = parseHash();
      if (mode !== state.mode) {
        state.mode = mode;
        updateModeButtons();
        renderActiveMode();
      }
      if (subject && subject !== state.currentSubjectId) {
        const exists = state.subjects.some((s) => s.id === subject);
        if (exists) selectSubject(subject, { replaceHash: true });
      }
    });

    // Anki interactions
    el.flashcard.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      flipAnkiCard();
    });

    el.flipCardBtn.addEventListener("click", () => flipAnkiCard(true));
    el.cardHintBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleHint();
    });

    el.ratingButtons.querySelectorAll(".rate-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const rating = btn.dataset.rating;
        if (rating) rateCurrentCard(rating);
      });
    });

    el.ankiTopicFilter.addEventListener("change", (e) => {
      state.anki.topic = e.target.value;
      buildAnkiQueue();
    });

    el.ankiUnmasteredToggle.addEventListener("change", (e) => {
      state.anki.unmasteredOnly = e.target.checked;
      buildAnkiQueue();
    });

    el.ankiShuffleBtn.addEventListener("click", () => {
      state.anki.queue = shuffleArray(state.anki.queue);
      state.anki.isFlipped = false;
      state.anki.hintVisible = false;
      renderAnkiCard();
    });

    el.ankiResetBtn.addEventListener("click", () => {
      el.confirmModal.hidden = false;
      el.confirmCancelBtn.focus();
    });

    el.confirmCancelBtn.addEventListener("click", () => {
      el.confirmModal.hidden = true;
    });

    el.confirmOkBtn.addEventListener("click", () => {
      el.confirmModal.hidden = true;
      resetCurrentSubjectProgress();
    });

    el.confirmModal.addEventListener("click", (e) => {
      if (e.target === el.confirmModal) el.confirmModal.hidden = true;
    });

    el.completeStudyAllBtn.addEventListener("click", () => {
      state.anki.unmasteredOnly = false;
      el.ankiUnmasteredToggle.checked = false;
      buildAnkiQueue();
    });

    el.completeRestartBtn.addEventListener("click", () => buildAnkiQueue());
    el.completeToKeywordsBtn.addEventListener("click", () => setMode("keywords"));

    // Keyword interactions
    el.kwSearchInput.addEventListener("input", (e) => {
      state.keywords.search = e.target.value;
      el.kwSearchClear.hidden = !state.keywords.search;
      renderKeywordsView();
    });

    el.kwSearchClear.addEventListener("click", () => {
      state.keywords.search = "";
      el.kwSearchInput.value = "";
      el.kwSearchClear.hidden = true;
      el.kwSearchInput.focus();
      renderKeywordsView();
    });

    el.kwBlurToggle.addEventListener("change", (e) => {
      state.keywords.blurMode = e.target.checked;
      state.keywords.revealedIds.clear();
      renderKeywordsView();
    });

    el.kwFlaggedToggle.addEventListener("change", (e) => {
      state.keywords.flaggedOnly = e.target.checked;
      renderKeywordsView();
    });

    el.kwToggleAllBtn.addEventListener("click", () => {
      const allKeywords = state.currentSubjectData?.keywords || [];
      const topics = [...new Set(allKeywords.map((k) => k.topic))];
      const allCollapsed = topics.every((t) => state.keywords.collapsedTopics.has(t));
      if (allCollapsed) {
        state.keywords.collapsedTopics.clear();
      } else {
        topics.forEach((t) => state.keywords.collapsedTopics.add(t));
      }
      renderKeywordsView();
    });

    el.kwClearFiltersBtn.addEventListener("click", () => {
      state.keywords.search = "";
      state.keywords.flaggedOnly = false;
      el.kwSearchInput.value = "";
      el.kwSearchClear.hidden = true;
      el.kwFlaggedToggle.checked = false;
      renderKeywordsView();
    });

    // Global Keyboard Shortcuts (Anki Mode)
    document.addEventListener("keydown", (e) => {
      if (!el.confirmModal.hidden) {
        if (e.key === "Escape") el.confirmModal.hidden = true;
        return;
      }

      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (state.mode !== "anki" || !state.currentSubjectData || !state.anki.queue.length) {
        return;
      }

      if (e.code === "Space" || e.key === "Enter") {
        // Don't hijack Enter/Space when focused on an explicit button
        if (tag === "BUTTON" && document.activeElement !== el.flashcard) return;
        e.preventDefault();
        flipAnkiCard();
        return;
      }

      if (e.key === "h" || e.key === "H") {
        e.preventDefault();
        toggleHint();
        return;
      }

      if (state.anki.isFlipped) {
        const ratingMap = { "1": "again", "2": "hard", "3": "good", "4": "easy" };
        if (ratingMap[e.key]) {
          e.preventDefault();
          rateCurrentCard(ratingMap[e.key]);
        }
      }
    });
  }

  /* ========================================================================
     7. Bootstrap
     ======================================================================== */

  function init() {
    initTheme();
    bindEvents();
    loadManifest();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
