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
  const EXAM_PREFIX = "cram_exam_";

  const EXAM_FORMAT_LABELS = {
    not_true: "NOT",
    analogy: "Analogy",
    is_true: "IS True",
    odd_one_out: "Odd One Out",
    belongs_to: "Belongs To",
    statement_to_keyword: "Term Match",
    two_statements: "I & II",
    process_order: "Process Order",
  };

  const state = {
    manifest: null,
    subjects: [],
    currentSubjectId: null,
    currentSubjectData: null,
    mode: "anki", // 'anki' | 'keywords' | 'exam'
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

    // Mock Exam state
    exam: {
      view: "setup", // 'empty' | 'setup' | 'active' | 'results'
      topic: "all",
      count: "20", // '10' | '20' | 'all'
      feedbackMode: "instant", // 'instant' | 'exam'
      shuffle: true,
      timerSetting: "0", // '0' | 'auto' | seconds string
      questions: [], // active session questions (with remapped choices/answerIndex)
      sourceQuestionIds: [], // original IDs for Retake Same Set
      currentIndex: 0,
      answers: {}, // { [qIndex]: selectedChoiceIndex }
      startedAt: null,
      elapsedSeconds: 0,
      remainingSeconds: 0,
      timerId: null,
      reviewFilter: "all", // 'all' | 'missed' | 'correct'
      lastResult: null,
      history: null,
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
    modeExamBtn: document.getElementById("mode-exam-btn"),
    themeToggleBtn: document.getElementById("theme-toggle-btn"),

    viewLoading: document.getElementById("view-loading"),
    viewEmpty: document.getElementById("view-empty"),
    viewError: document.getElementById("view-error"),
    errorMessage: document.getElementById("error-message"),
    retryLoadBtn: document.getElementById("retry-load-btn"),
    viewAnki: document.getElementById("view-anki"),
    viewKeywords: document.getElementById("view-keywords"),
    viewExam: document.getElementById("view-exam"),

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

    // Mock Exam controls
    examEmpty: document.getElementById("exam-empty"),
    examEmptyToAnkiBtn: document.getElementById("exam-empty-to-anki-btn"),
    examEmptyToKwBtn: document.getElementById("exam-empty-to-kw-btn"),

    examSetup: document.getElementById("exam-setup"),
    examSetupTitle: document.getElementById("exam-setup-title"),
    examSetupSub: document.getElementById("exam-setup-sub"),
    examHistorySummary: document.getElementById("exam-history-summary"),
    examBestScore: document.getElementById("exam-best-score"),
    examLastScore: document.getElementById("exam-last-score"),
    examAttemptsCount: document.getElementById("exam-attempts-count"),
    examTopicFilter: document.getElementById("exam-topic-filter"),
    examCountGroup: document.getElementById("exam-count-group"),
    examModeGroup: document.getElementById("exam-mode-group"),
    examModeHint: document.getElementById("exam-mode-hint"),
    examTimerSelect: document.getElementById("exam-timer-select"),
    examShuffleToggle: document.getElementById("exam-shuffle-toggle"),
    examRetakeLastMissedBtn: document.getElementById("exam-retake-last-missed-btn"),
    examLastMissedCount: document.getElementById("exam-last-missed-count"),
    examStartBtn: document.getElementById("exam-start-btn"),

    examStage: document.getElementById("exam-stage"),
    examCounter: document.getElementById("exam-counter"),
    examModePill: document.getElementById("exam-mode-pill"),
    examTimerDisplay: document.getElementById("exam-timer-display"),
    examTimerText: document.getElementById("exam-timer-text"),
    examFinishEarlyBtn: document.getElementById("exam-finish-early-btn"),
    examQuitBtn: document.getElementById("exam-quit-btn"),
    examProgressBar: document.getElementById("exam-progress-bar"),
    examProgCorrect: document.getElementById("exam-prog-correct"),
    examProgWrong: document.getElementById("exam-prog-wrong"),
    examProgAnswered: document.getElementById("exam-prog-answered"),

    examQNumBadge: document.getElementById("exam-q-num-badge"),
    examTopicBadge: document.getElementById("exam-topic-badge"),
    examFormatBadge: document.getElementById("exam-format-badge"),
    examQuestionStem: document.getElementById("exam-question-stem"),
    examStatementsBox: document.getElementById("exam-statements-box"),
    examStatement1: document.getElementById("exam-statement-1"),
    examStatement2: document.getElementById("exam-statement-2"),
    examChoicesList: document.getElementById("exam-choices-list"),
    examInstantFeedback: document.getElementById("exam-instant-feedback"),
    examFeedbackStatus: document.getElementById("exam-feedback-status"),
    examFeedbackExplanation: document.getElementById("exam-feedback-explanation"),

    examPrevBtn: document.getElementById("exam-prev-btn"),
    examAnsweredIndicator: document.getElementById("exam-answered-indicator"),
    examNextBtn: document.getElementById("exam-next-btn"),

    examResults: document.getElementById("exam-results"),
    examResPct: document.getElementById("exam-res-pct"),
    examResFraction: document.getElementById("exam-res-fraction"),
    examResVerdict: document.getElementById("exam-res-verdict"),
    examResNewBest: document.getElementById("exam-res-new-best"),
    examResTitle: document.getElementById("exam-res-title"),
    examResSub: document.getElementById("exam-res-sub"),
    examRetakeMissedBtn: document.getElementById("exam-retake-missed-btn"),
    examNewSessionBtn: document.getElementById("exam-new-session-btn"),
    examRetakeAllBtn: document.getElementById("exam-retake-all-btn"),
    examBreakdownTopics: document.getElementById("exam-breakdown-topics"),
    examBreakdownTypes: document.getElementById("exam-breakdown-types"),
    examReviewFilter: document.getElementById("exam-review-filter"),
    examReviewList: document.getElementById("exam-review-list"),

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
    const rawMode = params.get("mode");
    const mode =
      rawMode === "keywords" ? "keywords" : rawMode === "exam" ? "exam" : "anki";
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

    const rawExam = Array.isArray(raw.mockExam) ? raw.mockExam : [];
    const mockExam = rawExam
      .filter((q) => q && Array.isArray(q.choices) && q.choices.length === 4)
      .map((q, idx) => ({
        id: q.id || `${subjectMeta.id}-exam-${String(idx + 1).padStart(3, "0")}`,
        topic: q.topic || "General",
        type: q.type || "is_true",
        question: q.question || "",
        statements: Array.isArray(q.statements) && q.statements.length >= 2 ? q.statements.slice(0, 2) : null,
        choices: q.choices.slice(0, 4),
        answerIndex:
          Number.isInteger(q.answerIndex) && q.answerIndex >= 0 && q.answerIndex <= 3
            ? q.answerIndex
            : 0,
        explanation: q.explanation || "",
      }));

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
      mockExam,
    };
  }

  function showTopLevelView(viewName) {
    el.viewLoading.hidden = viewName !== "loading";
    el.viewEmpty.hidden = viewName !== "empty";
    el.viewError.hidden = viewName !== "error";
    el.viewAnki.hidden = viewName !== "anki";
    el.viewKeywords.hidden = viewName !== "keywords";
    el.viewExam.hidden = viewName !== "exam";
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
    const examSummary = data.mockExam.length > 0 ? ` · ${data.mockExam.length} exam Qs` : "";
    el.subjectMetaSub.textContent = `${data.flashcards.length} cards · ${data.keywords.length} keywords${examSummary}`;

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

    initExamForSubject(data);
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
    if (mode !== "anki" && mode !== "keywords" && mode !== "exam") return;
    state.mode = mode;
    updateModeButtons();
    syncHash();
    if (state.currentSubjectData) {
      renderActiveMode();
    }
  }

  function updateModeButtons() {
    const isAnki = state.mode === "anki";
    const isKeywords = state.mode === "keywords";
    const isExam = state.mode === "exam";
    el.modeAnkiBtn.classList.toggle("is-active", isAnki);
    el.modeAnkiBtn.setAttribute("aria-selected", String(isAnki));
    el.modeKeywordsBtn.classList.toggle("is-active", isKeywords);
    el.modeKeywordsBtn.setAttribute("aria-selected", String(isKeywords));
    el.modeExamBtn.classList.toggle("is-active", isExam);
    el.modeExamBtn.setAttribute("aria-selected", String(isExam));
  }

  function renderActiveMode() {
    if (!state.currentSubjectData) return;
    showTopLevelView(state.mode);
    if (state.mode === "anki") {
      renderAnkiCard();
    } else if (state.mode === "keywords") {
      renderKeywordsView();
    } else {
      renderExamView();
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
     5.5. Mode 3: Mock Exam Simulator
     ======================================================================== */

  function stopExamTimer() {
    if (state.exam.timerId !== null) {
      clearInterval(state.exam.timerId);
      state.exam.timerId = null;
    }
  }

  function formatDuration(totalSeconds) {
    const clamped = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function getExamFormatLabel(type) {
    return EXAM_FORMAT_LABELS[type] || "Multiple Choice";
  }

  function renderExamStemHtml(questionObj) {
    const raw = questionObj.question || "";
    if (questionObj.type === "analogy" && raw.includes("::")) {
      const lines = raw.split("\n");
      return lines
        .map((line) => {
          const trimmed = line.trim();
          if (!trimmed) return "";
          if (trimmed.includes("::")) {
            return `<div class="analogy-callout">${parseInlineMarkdown(escapeHtml(trimmed))}</div>`;
          }
          return `<p>${parseInlineMarkdown(escapeHtml(trimmed))}</p>`;
        })
        .join("");
    }
    return renderMarkdown(raw);
  }

  function initExamForSubject(data) {
    stopExamTimer();
    const questions = data.mockExam || [];
    state.exam.topic = "all";
    state.exam.questions = [];
    state.exam.sourceQuestionIds = [];
    state.exam.currentIndex = 0;
    state.exam.answers = {};
    state.exam.startedAt = null;
    state.exam.elapsedSeconds = 0;
    state.exam.remainingSeconds = 0;
    state.exam.reviewFilter = "all";
    state.exam.lastResult = null;
    state.exam.history = safeReadJSON(`${EXAM_PREFIX}${data.id}`, null);
    state.exam.view = questions.length === 0 ? "empty" : "setup";

    populateExamTopicFilter();
    renderExamSetup();
  }

  function populateExamTopicFilter() {
    const pool = state.currentSubjectData?.mockExam || [];
    const topics = [...new Set(pool.map((q) => q.topic))];
    el.examTopicFilter.innerHTML = `<option value="all">All Topics (${pool.length})</option>`;
    topics.forEach((topic) => {
      const count = pool.filter((q) => q.topic === topic).length;
      const opt = document.createElement("option");
      opt.value = topic;
      opt.textContent = `${topic} (${count})`;
      el.examTopicFilter.appendChild(opt);
    });
    el.examTopicFilter.value = state.exam.topic;
  }

  function getFilteredExamPool() {
    const pool = state.currentSubjectData?.mockExam || [];
    return state.exam.topic === "all"
      ? pool
      : pool.filter((q) => q.topic === state.exam.topic);
  }

  function getEffectiveExamQuestionCount() {
    const poolLen = getFilteredExamPool().length;
    if (state.exam.count === "all") return poolLen;
    const desired = Number(state.exam.count) || poolLen;
    return Math.min(desired, poolLen);
  }

  function renderExamView() {
    const hasQuestions = (state.currentSubjectData?.mockExam?.length || 0) > 0;
    if (!hasQuestions) {
      state.exam.view = "empty";
    }
    el.examEmpty.hidden = state.exam.view !== "empty";
    el.examSetup.hidden = state.exam.view !== "setup";
    el.examStage.hidden = state.exam.view !== "active";
    el.examResults.hidden = state.exam.view !== "results";

    if (state.exam.view === "setup") {
      renderExamSetup();
    } else if (state.exam.view === "active") {
      renderExamQuestion();
    } else if (state.exam.view === "results") {
      renderExamResults();
    }
  }

  function renderExamSetup() {
    const data = state.currentSubjectData;
    if (!data) return;
    const allQuestions = data.mockExam || [];
    const pool = getFilteredExamPool();
    const effectiveCount = getEffectiveExamQuestionCount();

    el.examSetupTitle.textContent = `${data.name} Mock Exam`;
    el.examSetupSub.textContent =
      state.exam.topic === "all"
        ? `${allQuestions.length} high-yield questions across ${new Set(allQuestions.map((q) => q.topic)).size} topics`
        : `${pool.length} questions in "${state.exam.topic}"`;

    // History strip
    const hist = state.exam.history;
    if (hist && hist.attempts > 0) {
      el.examHistorySummary.hidden = false;
      el.examBestScore.textContent = `${hist.bestPct}%`;
      el.examLastScore.textContent = `${hist.lastPct}%`;
      el.examAttemptsCount.textContent = String(hist.attempts);
    } else {
      el.examHistorySummary.hidden = true;
    }

    // Last missed quick button
    const validIds = new Set(allQuestions.map((q) => q.id));
    const lastMissed = Array.isArray(hist?.lastMissedIds)
      ? hist.lastMissedIds.filter((id) => validIds.has(id))
      : [];
    el.examRetakeLastMissedBtn.hidden = lastMissed.length === 0;
    el.examLastMissedCount.textContent = String(lastMissed.length);

    // Update count segmented buttons
    el.examCountGroup.querySelectorAll(".seg-btn").forEach((btn) => {
      const val = btn.dataset.count;
      btn.classList.toggle("is-active", val === state.exam.count);
      if (val === "all") {
        btn.textContent = `All (${pool.length})`;
      } else {
        const n = Number(val);
        btn.disabled = pool.length < n && pool.length > 0;
        btn.textContent = String(n);
      }
    });

    // If active count button became disabled (e.g., topic has < 20 Qs), fall back to 'all'
    const activeCountBtn = el.examCountGroup.querySelector(".seg-btn.is-active");
    if (activeCountBtn && activeCountBtn.disabled) {
      state.exam.count = "all";
      el.examCountGroup.querySelectorAll(".seg-btn").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.count === "all");
      });
    }

    // Update mode segmented buttons
    el.examModeGroup.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.examMode === state.exam.feedbackMode);
    });
    el.examModeHint.textContent =
      state.exam.feedbackMode === "instant"
        ? "Shows the correct answer and explanation immediately after each choice."
        : "Hides answers until you finish and submit — simulates real exam pressure.";

    el.examShuffleToggle.checked = state.exam.shuffle;
    el.examTimerSelect.value = state.exam.timerSetting;

    const finalCount = getEffectiveExamQuestionCount();
    el.examStartBtn.disabled = finalCount === 0;
    el.examStartBtn.textContent = `Start Mock Exam (${finalCount} ${finalCount === 1 ? "Question" : "Questions"})`;
  }

  function prepareExamQuestion(q, shouldShuffleChoices) {
    // Keep canonical I / II / Both / Neither choice order for two_statements
    if (!shouldShuffleChoices || q.type === "two_statements") {
      return {
        ...q,
        choices: [...q.choices],
        answerIndex: q.answerIndex,
      };
    }

    const indexed = q.choices.map((text, idx) => ({
      text,
      isCorrect: idx === q.answerIndex,
    }));
    const shuffled = shuffleArray(indexed);
    return {
      ...q,
      choices: shuffled.map((item) => item.text),
      answerIndex: shuffled.findIndex((item) => item.isCorrect),
    };
  }

  function startExamSession({ customQuestionIds = null } = {}) {
    stopExamTimer();
    const allQuestions = state.currentSubjectData?.mockExam || [];
    let selectedPool = [];

    if (Array.isArray(customQuestionIds) && customQuestionIds.length > 0) {
      const idSet = new Set(customQuestionIds);
      selectedPool = allQuestions.filter((q) => idSet.has(q.id));
    } else {
      selectedPool = [...getFilteredExamPool()];
    }

    if (selectedPool.length === 0) return;

    if (state.exam.shuffle) {
      selectedPool = shuffleArray(selectedPool);
    }

    if (!customQuestionIds) {
      const targetCount = getEffectiveExamQuestionCount();
      selectedPool = selectedPool.slice(0, targetCount);
    }

    const prepared = selectedPool.map((q) => prepareExamQuestion(q, state.exam.shuffle));

    state.exam.questions = prepared;
    state.exam.sourceQuestionIds = prepared.map((q) => q.id);
    state.exam.currentIndex = 0;
    state.exam.answers = {};
    state.exam.startedAt = Date.now();
    state.exam.elapsedSeconds = 0;
    state.exam.reviewFilter = "all";
    state.exam.view = "active";

    // Configure optional countdown timer
    let totalTimerSeconds = 0;
    if (state.exam.timerSetting === "auto") {
      totalTimerSeconds = prepared.length * 60;
    } else {
      totalTimerSeconds = Number(state.exam.timerSetting) || 0;
    }

    state.exam.remainingSeconds = totalTimerSeconds;
    if (totalTimerSeconds > 0) {
      el.examTimerDisplay.hidden = false;
      updateExamTimerUI();
      state.exam.timerId = setInterval(() => {
        state.exam.remainingSeconds -= 1;
        updateExamTimerUI();
        if (state.exam.remainingSeconds <= 0) {
          stopExamTimer();
          finishExamSession({ timedOut: true });
        }
      }, 1000);
    } else {
      el.examTimerDisplay.hidden = true;
    }

    renderExamView();
  }

  function updateExamTimerUI() {
    const secs = Math.max(0, state.exam.remainingSeconds);
    el.examTimerText.textContent = formatDuration(secs);
    el.examTimerDisplay.classList.toggle("is-warning", secs > 60 && secs <= 180);
    el.examTimerDisplay.classList.toggle("is-critical", secs <= 60);
  }

  function renderExamProgress() {
    const total = state.exam.questions.length;
    const idx = state.exam.currentIndex;
    const answeredKeys = Object.keys(state.exam.answers);
    const answeredCount = answeredKeys.length;

    el.examCounter.textContent = `Question ${idx + 1} of ${total}`;
    el.examAnsweredIndicator.textContent = `${answeredCount} / ${total} answered`;

    el.examModePill.textContent =
      state.exam.feedbackMode === "instant" ? "Instant" : "Exam Mode";
    el.examModePill.className = `status-badge ${
      state.exam.feedbackMode === "instant" ? "status-good" : "status-hard"
    }`;

    if (state.exam.feedbackMode === "instant") {
      let correct = 0;
      let wrong = 0;
      answeredKeys.forEach((k) => {
        const qIdx = Number(k);
        const q = state.exam.questions[qIdx];
        if (!q) return;
        if (state.exam.answers[qIdx] === q.answerIndex) correct++;
        else wrong++;
      });
      el.examProgCorrect.style.width = total > 0 ? `${(correct / total) * 100}%` : "0%";
      el.examProgWrong.style.width = total > 0 ? `${(wrong / total) * 100}%` : "0%";
      el.examProgAnswered.style.width = "0%";
    } else {
      el.examProgCorrect.style.width = "0%";
      el.examProgWrong.style.width = "0%";
      el.examProgAnswered.style.width = total > 0 ? `${(answeredCount / total) * 100}%` : "0%";
    }

    el.examProgressBar.setAttribute(
      "aria-valuenow",
      total > 0 ? String(Math.round((answeredCount / total) * 100)) : "0"
    );
  }

  function renderExamQuestion() {
    const total = state.exam.questions.length;
    const idx = state.exam.currentIndex;
    const q = state.exam.questions[idx];
    if (!q) return;

    renderExamProgress();

    el.examQNumBadge.textContent = `Q${idx + 1}`;
    el.examTopicBadge.textContent = q.topic;
    el.examFormatBadge.textContent = getExamFormatLabel(q.type);
    el.examFormatBadge.className = `exam-format-badge fmt-${q.type}`;

    el.examQuestionStem.innerHTML = renderExamStemHtml(q);

    // Statement I & II block
    if (q.statements && q.statements.length >= 2) {
      el.examStatementsBox.hidden = false;
      el.examStatement1.innerHTML = parseInlineMarkdown(escapeHtml(q.statements[0]));
      el.examStatement2.innerHTML = parseInlineMarkdown(escapeHtml(q.statements[1]));
    } else {
      el.examStatementsBox.hidden = true;
    }

    const selected = state.exam.answers[idx];
    const hasAnswered = selected !== undefined;
    const isInstant = state.exam.feedbackMode === "instant";
    const isLocked = isInstant && hasAnswered;
    const letters = ["A", "B", "C", "D"];

    el.examChoicesList.innerHTML = "";
    q.choices.forEach((choiceText, choiceIdx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "exam-choice-btn";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", String(selected === choiceIdx));

      if (isLocked) {
        btn.disabled = true;
        if (choiceIdx === q.answerIndex) {
          btn.classList.add("is-correct");
        } else if (choiceIdx === selected) {
          btn.classList.add("is-wrong");
        } else {
          btn.classList.add("is-dimmed");
        }
      } else if (selected === choiceIdx) {
        btn.classList.add("is-selected");
      }

      btn.innerHTML = `
        <span class="exam-choice-letter">${letters[choiceIdx]}</span>
        <span class="exam-choice-text">${parseInlineMarkdown(escapeHtml(choiceText))}</span>
      `;
      btn.addEventListener("click", () => selectExamChoice(choiceIdx));
      el.examChoicesList.appendChild(btn);
    });

    // Instant Feedback Box
    if (isLocked) {
      const isCorrect = selected === q.answerIndex;
      el.examInstantFeedback.hidden = false;
      el.examInstantFeedback.className = `exam-feedback-box ${isCorrect ? "is-correct" : "is-wrong"}`;
      el.examFeedbackStatus.textContent = isCorrect
        ? "Correct!"
        : `Incorrect — Correct Answer: ${letters[q.answerIndex]}`;
      el.examFeedbackExplanation.innerHTML = renderMarkdown(q.explanation || "");
    } else {
      el.examInstantFeedback.hidden = true;
    }

    // Bottom Navigation Buttons
    el.examPrevBtn.disabled = idx === 0;
    const isLast = idx === total - 1;
    const nextLabel = isLast
      ? isInstant
        ? "View Results"
        : "Submit Exam"
      : "Next →";
    el.examNextBtn.innerHTML = `<span>${nextLabel}</span><kbd>Enter</kbd>`;
  }

  function selectExamChoice(choiceIdx) {
    if (state.exam.view !== "active") return;
    const idx = state.exam.currentIndex;
    const q = state.exam.questions[idx];
    if (!q || choiceIdx < 0 || choiceIdx > 3) return;

    // In instant mode, lock after first selection
    if (state.exam.feedbackMode === "instant" && state.exam.answers[idx] !== undefined) {
      return;
    }

    state.exam.answers[idx] = choiceIdx;
    renderExamQuestion();
  }

  function goToNextExamQuestion() {
    if (state.exam.view !== "active") return;
    const lastIdx = state.exam.questions.length - 1;
    if (state.exam.currentIndex < lastIdx) {
      state.exam.currentIndex += 1;
      renderExamQuestion();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      finishExamSession({ timedOut: false });
    }
  }

  function goToPrevExamQuestion() {
    if (state.exam.view !== "active") return;
    if (state.exam.currentIndex > 0) {
      state.exam.currentIndex -= 1;
      renderExamQuestion();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function finishExamSession({ timedOut = false } = {}) {
    stopExamTimer();
    const questions = state.exam.questions;
    const total = questions.length;
    if (total === 0) return;

    const elapsed = state.exam.startedAt
      ? Math.max(1, Math.round((Date.now() - state.exam.startedAt) / 1000))
      : 0;
    state.exam.elapsedSeconds = elapsed;

    let correct = 0;
    const missedIds = [];
    const topicStats = new Map();
    const typeStats = new Map();

    questions.forEach((q, idx) => {
      const selected = state.exam.answers[idx];
      const isCorrect = selected === q.answerIndex;
      if (isCorrect) {
        correct++;
      } else {
        missedIds.push(q.id);
      }

      if (!topicStats.has(q.topic)) topicStats.set(q.topic, { correct: 0, total: 0 });
      const ts = topicStats.get(q.topic);
      ts.total += 1;
      if (isCorrect) ts.correct += 1;

      if (!typeStats.has(q.type)) typeStats.set(q.type, { correct: 0, total: 0 });
      const fs = typeStats.get(q.type);
      fs.total += 1;
      if (isCorrect) fs.correct += 1;
    });

    const pct = Math.round((correct / total) * 100);
    const prevHist = state.exam.history || {
      bestPct: 0,
      lastPct: 0,
      lastScore: 0,
      lastTotal: 0,
      attempts: 0,
      lastMissedIds: [],
    };
    const isNewBest = prevHist.attempts === 0 || pct > prevHist.bestPct;
    const nextHist = {
      bestPct: Math.max(prevHist.bestPct || 0, pct),
      lastPct: pct,
      lastScore: correct,
      lastTotal: total,
      attempts: (prevHist.attempts || 0) + 1,
      lastMissedIds: missedIds,
      lastUpdated: new Date().toISOString(),
    };

    state.exam.history = nextHist;
    if (state.currentSubjectId) {
      safeWriteJSON(`${EXAM_PREFIX}${state.currentSubjectId}`, nextHist);
    }

    state.exam.lastResult = {
      correct,
      total,
      pct,
      elapsed,
      timedOut,
      isNewBest,
      missedIds,
      topicStats,
      typeStats,
    };
    state.exam.reviewFilter = "all";
    state.exam.view = "results";
    renderExamView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderBreakdownRows(container, entries) {
    container.innerHTML = "";
    // Sort lowest accuracy first so weak spots stand out immediately
    const sorted = [...entries].sort((a, b) => {
      const pa = a.total > 0 ? a.correct / a.total : 0;
      const pb = b.total > 0 ? b.correct / b.total : 0;
      return pa - pb;
    });

    sorted.forEach(({ label, correct, total }) => {
      const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
      const fillClass = pct >= 80 ? "fill-high" : pct >= 60 ? "fill-mid" : "fill-low";
      const row = document.createElement("div");
      row.className = "exam-breakdown-row";
      row.innerHTML = `
        <div class="exam-breakdown-row-top">
          <span class="exam-breakdown-label" title="${escapeHtml(label)}">${escapeHtml(label)}</span>
          <span class="exam-breakdown-stat">${correct}/${total} (${pct}%)</span>
        </div>
        <div class="exam-breakdown-bar">
          <div class="exam-breakdown-fill ${fillClass}" style="width: ${pct}%"></div>
        </div>
      `;
      container.appendChild(row);
    });
  }

  function renderExamResults() {
    const res = state.exam.lastResult;
    if (!res) return;

    const ringWrap = el.examResPct.closest(".exam-score-ring-wrap");
    ringWrap.classList.remove("score-high", "score-mid", "score-low");
    ringWrap.classList.add(res.pct >= 80 ? "score-high" : res.pct >= 60 ? "score-mid" : "score-low");

    el.examResPct.textContent = `${res.pct}%`;
    el.examResFraction.textContent = `${res.correct} / ${res.total} correct`;

    let verdictText = "Needs Cram";
    let verdictClass = "status-again";
    if (res.pct >= 85) {
      verdictText = "Exam Ready";
      verdictClass = "status-easy";
    } else if (res.pct >= 70) {
      verdictText = "Solid Pass";
      verdictClass = "status-good";
    } else if (res.pct >= 55) {
      verdictText = "Getting Close";
      verdictClass = "status-hard";
    }
    el.examResVerdict.textContent = verdictText;
    el.examResVerdict.className = `status-badge ${verdictClass}`;
    el.examResNewBest.hidden = !res.isNewBest;

    el.examResTitle.textContent = res.timedOut
      ? "Time's Up — Exam Submitted"
      : `${state.currentSubjectData?.name || ""} Mock Exam Complete`;
    el.examResSub.textContent = `Time: ${formatDuration(res.elapsed)} · Best Score: ${state.exam.history?.bestPct ?? res.pct}% · Missed: ${res.missedIds.length}`;

    if (res.missedIds.length > 0) {
      el.examRetakeMissedBtn.hidden = false;
      el.examRetakeMissedBtn.textContent = `Retake Missed Only (${res.missedIds.length})`;
    } else {
      el.examRetakeMissedBtn.hidden = true;
    }

    renderBreakdownRows(
      el.examBreakdownTopics,
      Array.from(res.topicStats.entries()).map(([topic, s]) => ({
        label: topic,
        correct: s.correct,
        total: s.total,
      }))
    );

    renderBreakdownRows(
      el.examBreakdownTypes,
      Array.from(res.typeStats.entries()).map(([type, s]) => ({
        label: getExamFormatLabel(type),
        correct: s.correct,
        total: s.total,
      }))
    );

    renderExamReviewList();
  }

  function renderExamReviewList() {
    const questions = state.exam.questions;
    const res = state.exam.lastResult;
    if (!res) return;

    // Update filter pills text & active state
    el.examReviewFilter.querySelectorAll(".seg-btn").forEach((btn) => {
      const f = btn.dataset.reviewFilter;
      btn.classList.toggle("is-active", f === state.exam.reviewFilter);
      if (f === "all") btn.textContent = `All (${res.total})`;
      else if (f === "missed") btn.textContent = `Missed (${res.missedIds.length})`;
      else if (f === "correct") btn.textContent = `Correct (${res.correct})`;
    });

    const letters = ["A", "B", "C", "D"];
    const fragment = document.createDocumentFragment();
    let shownCount = 0;

    questions.forEach((q, idx) => {
      const selected = state.exam.answers[idx];
      const isCorrect = selected === q.answerIndex;
      if (state.exam.reviewFilter === "missed" && isCorrect) return;
      if (state.exam.reviewFilter === "correct" && !isCorrect) return;
      shownCount++;

      const card = document.createElement("article");
      card.className = `exam-review-card ${isCorrect ? "is-correct" : "is-wrong"}`;

      const statusLabel = isCorrect
        ? "Correct"
        : selected === undefined
        ? "Unanswered"
        : "Missed";
      const statusCls = isCorrect ? "status-easy" : "status-again";

      let statementsHtml = "";
      if (q.statements && q.statements.length >= 2) {
        statementsHtml = `
          <div class="exam-statements-box">
            <div class="exam-statement-row">
              <span class="exam-statement-tag">Statement I</span>
              <div class="exam-statement-text">${parseInlineMarkdown(escapeHtml(q.statements[0]))}</div>
            </div>
            <div class="exam-statement-row">
              <span class="exam-statement-tag">Statement II</span>
              <div class="exam-statement-text">${parseInlineMarkdown(escapeHtml(q.statements[1]))}</div>
            </div>
          </div>
        `;
      }

      const choicesHtml = q.choices
        .map((choiceText, cIdx) => {
          const isRightChoice = cIdx === q.answerIndex;
          const isUserWrong = selected === cIdx && !isRightChoice;
          const cls = isRightChoice ? "is-correct" : isUserWrong ? "is-wrong" : "";
          const tag = isRightChoice
            ? selected === cIdx
              ? "Your Answer ✓"
              : "Correct Answer"
            : isUserWrong
            ? "Your Answer ✕"
            : "";
          return `
            <div class="exam-review-choice ${cls}">
              <strong>${letters[cIdx]}.</strong>
              <span>${parseInlineMarkdown(escapeHtml(choiceText))}</span>
              ${tag ? `<span class="exam-review-choice-tag">${tag}</span>` : ""}
            </div>
          `;
        })
        .join("");

      card.innerHTML = `
        <div class="exam-review-card-top">
          <div class="exam-badges">
            <span class="exam-q-num">Q${idx + 1}</span>
            <span class="topic-badge">${escapeHtml(q.topic)}</span>
            <span class="exam-format-badge fmt-${escapeHtml(q.type)}">${escapeHtml(getExamFormatLabel(q.type))}</span>
          </div>
          <span class="status-badge ${statusCls}">${statusLabel}</span>
        </div>
        <div class="exam-review-stem">${renderExamStemHtml(q)}</div>
        ${statementsHtml}
        <div class="exam-review-choices">${choicesHtml}</div>
        <div class="exam-review-explanation">
          <strong>Explanation:</strong> ${parseInlineMarkdown(escapeHtml(q.explanation || ""))}
        </div>
      `;

      fragment.appendChild(card);
    });

    el.examReviewList.innerHTML = "";
    if (shownCount === 0) {
      const emptyMsg = document.createElement("div");
      emptyMsg.className = "state-card";
      emptyMsg.innerHTML = `<p class="state-desc" style="margin-bottom:0">No questions match this filter.</p>`;
      el.examReviewList.appendChild(emptyMsg);
    } else {
      el.examReviewList.appendChild(fragment);
    }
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
    el.modeExamBtn.addEventListener("click", () => setMode("exam"));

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

    // Mock Exam interactions
    el.examEmptyToAnkiBtn.addEventListener("click", () => setMode("anki"));
    el.examEmptyToKwBtn.addEventListener("click", () => setMode("keywords"));

    el.examTopicFilter.addEventListener("change", (e) => {
      state.exam.topic = e.target.value;
      renderExamSetup();
    });

    el.examCountGroup.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.disabled) return;
        state.exam.count = btn.dataset.count;
        renderExamSetup();
      });
    });

    el.examModeGroup.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.exam.feedbackMode = btn.dataset.examMode;
        renderExamSetup();
      });
    });

    el.examTimerSelect.addEventListener("change", (e) => {
      state.exam.timerSetting = e.target.value;
    });

    el.examShuffleToggle.addEventListener("change", (e) => {
      state.exam.shuffle = e.target.checked;
    });

    el.examStartBtn.addEventListener("click", () => startExamSession());

    el.examRetakeLastMissedBtn.addEventListener("click", () => {
      const missed = state.exam.history?.lastMissedIds || [];
      if (missed.length > 0) startExamSession({ customQuestionIds: missed });
    });

    el.examPrevBtn.addEventListener("click", goToPrevExamQuestion);
    el.examNextBtn.addEventListener("click", goToNextExamQuestion);
    el.examFinishEarlyBtn.addEventListener("click", () => finishExamSession({ timedOut: false }));
    el.examQuitBtn.addEventListener("click", () => {
      stopExamTimer();
      state.exam.view = "setup";
      renderExamView();
    });

    el.examRetakeMissedBtn.addEventListener("click", () => {
      const missed = state.exam.lastResult?.missedIds || [];
      if (missed.length > 0) startExamSession({ customQuestionIds: missed });
    });

    el.examRetakeAllBtn.addEventListener("click", () => {
      if (state.exam.sourceQuestionIds.length > 0) {
        startExamSession({ customQuestionIds: state.exam.sourceQuestionIds });
      } else {
        startExamSession();
      }
    });

    el.examNewSessionBtn.addEventListener("click", () => {
      state.exam.view = "setup";
      renderExamView();
    });

    el.examReviewFilter.querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.exam.reviewFilter = btn.dataset.reviewFilter;
        renderExamReviewList();
      });
    });

    // Global Keyboard Shortcuts (Anki Mode & Mock Exam Mode)
    document.addEventListener("keydown", (e) => {
      if (!el.confirmModal.hidden) {
        if (e.key === "Escape") el.confirmModal.hidden = true;
        return;
      }

      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      // Mode 1: Anki Shortcuts
      if (state.mode === "anki" && state.currentSubjectData && state.anki.queue.length) {
        if (e.code === "Space" || e.key === "Enter") {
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
        return;
      }

      // Mode 3: Mock Exam Shortcuts
      if (state.mode === "exam" && state.exam.view === "active" && state.exam.questions.length) {
        const keyLower = e.key.toLowerCase();
        const choiceKeyMap = { a: 0, b: 1, c: 2, d: 3, "1": 0, "2": 1, "3": 2, "4": 3 };
        if (Object.prototype.hasOwnProperty.call(choiceKeyMap, keyLower)) {
          e.preventDefault();
          selectExamChoice(choiceKeyMap[keyLower]);
          return;
        }

        if (e.key === "ArrowRight" || e.key === "Enter") {
          if (e.key === "Enter" && tag === "BUTTON" && !document.activeElement.classList.contains("exam-choice-btn")) {
            return;
          }
          e.preventDefault();
          goToNextExamQuestion();
          return;
        }

        if (e.key === "ArrowLeft") {
          e.preventDefault();
          goToPrevExamQuestion();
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
