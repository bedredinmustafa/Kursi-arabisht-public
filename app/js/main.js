/**
 * Kursi Arabisht — Kontrolluesi Kryesor v4
 * ---------------------------------------------------------------------------
 * - Preferenca studimi veçmas për çdo profil + dorëzim i sigurt në pajisje familjare
 * - Ndërrim i temës pa fshirë formularët + ruajtje në memorie e fushave të hyrjes (KA-03)
 * - Zhbëj (Undo) atomik me radhitje Promise + zbritje në study_days
 * - Radhë ruajtjeje offline (pending sync) + rifreskim automatik kur kthehet interneti
 * - Izolim a11y i anës joaktive të kartelës (inert/aria-hidden) + gjendje vizuale audio
 * - Kuiz me rishikim 1-kalimsh të fjalëve të gabuara + lidhje e Kuiz/Çiftet/Commute me study_days
 */

import { SQ } from "./i18n-sq.js";
import {
  buildStudySession,
  computeCurriculumBreakdown,
  computeProfileStats,
  filterWords,
  formatIntervalSq,
  formatLocalDateKey,
  getWordMasteryTier,
  isWordDue,
  isWordHard,
  requeueCardInSession,
  reviewCard,
  shuffleArray,
} from "./srs.js";
import {
  createDemoBackend,
  createSupabaseBackend,
  getConfig,
  isSupabaseConfigured,
  loadCognatesMap,
  PROFILE_COLORS,
} from "./storage-client.js";
import { onAudioStateChange, playWordAudio, stopAudio } from "./audio-player.js";
import { buildMatchRound, buildMultipleChoiceQuestion } from "./quiz-engine.js";
import {
  escapeHtml,
  renderAuthScreen,
  renderDictionaryResults,
  renderMainApp,
  renderProfilesScreen,
  renderSetupScreen,
  themeIconSvg,
} from "./components.js";

const THEME_STORAGE_KEY = "kursi_arabisht_theme";
const LAST_PROFILE_KEY = "kursi_arabisht_last_profile";
const LAST_ACTIVE_TS_KEY = "kursi_arabisht_last_active_ts";
const LEGACY_PREFS_KEY = "kursi_arabisht_prefs_v2";
const PROFILE_PREFS_PREFIX = "kursi_arabisht_prefs_v3_";
const MULTI_PROFILE_IDLE_MS = 30 * 60 * 1000; // 30 minuta

const appRoot = document.getElementById("app");
const toastRoot = document.getElementById("toast-root");
const metaThemeColor = document.getElementById("meta-theme-color");

let backend = null;
let toastTimer = null;
let commuteTimer = null;

function defaultPrefs() {
  return {
    tashkeel: "full", // "full" | "none"
    leximi: "always", // "always" | "peek" | "hidden"
    direction: "ar-sq", // "ar-sq" | "sq-ar"
    autoAudio: true,
  };
}

function loadPrefsForProfile(profileId) {
  const defaults = defaultPrefs();
  try {
    if (profileId) {
      const perProfile = localStorage.getItem(`${PROFILE_PREFS_PREFIX}${profileId}`);
      if (perProfile) return { ...defaults, ...JSON.parse(perProfile) };
    }
    const legacy = localStorage.getItem(LEGACY_PREFS_KEY);
    if (legacy) return { ...defaults, ...JSON.parse(legacy) };
  } catch {
    // ignore
  }
  return defaults;
}

function savePrefsForProfile(profileId, prefs) {
  try {
    const key = profileId ? `${PROFILE_PREFS_PREFIX}${profileId}` : LEGACY_PREFS_KEY;
    localStorage.setItem(key, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

function touchActivityTimestamp() {
  try {
    localStorage.setItem(LAST_ACTIVE_TS_KEY, String(Date.now()));
  } catch {
    // ignore
  }
}

const state = {
  screen: "boot", // "setup" | "auth" | "profiles" | "study"
  theme: loadInitialTheme(),
  prefs: loadPrefsForProfile(null),
  settingsOpen: false,

  // Auth (draft-et mbahen vetëm në memorie; fjalëkalimet kurrë në localStorage)
  authMode: "login",
  authError: "",
  authFieldError: "", // "email" | "password" | "passwordConfirm" | "classCode" | ""
  authNotice: "",
  authBusy: false,
  authDraft: { email: "", classCode: "" },
  authPreviewOpen: false,
  authPreviewFlipped: false,
  pendingEmail: "",
  sessionUser: null,

  // Profilet & Kopshti Familjar
  profiles: [],
  profileSummaries: new Map(),
  familyWeekly: { activeDays: 0, totalReviews: 0 },
  activeProfile: null,
  editingProfile: null,
  profileError: "",
  profileBusy: false,

  // Fjalori, Lidhjet & Progresi
  words: [],
  cognates: {},
  fromFallback: false,
  progressMap: new Map(),
  progressVersion: 0,
  studyDateKeys: [],
  pendingSyncCount: 0,

  // Navigimi & Modalitetet
  activeTab: "home", // "home" | "dictionary" | "progress"
  inFocusMode: false,
  focusReturnTab: "home",
  filterSheetOpen: false,
  expandedUnits: new Set(),
  toolsSheet: {
    open: false,
    word: null,
    tab: "trace", // "trace" | "note"
  },
  studyMode: "cards", // "cards" | "listening" | "quiz" | "match" | "commute"
  filters: { njesia: "", ligjerata: "", kategoria: "", smart: "" },
  shuffle: false,
  isFlipped: false,
  leximiRevealed: false,
  recapExpanded: false,
  lastActionUndo: null,

  // Sesioni SRS
  studySession: {
    mode: "srs",
    queue: [],
    initialTotal: 0,
    totalMatching: 0,
    completedCount: 0,
    knownClicks: 0,
    repeatClicks: 0,
    difficultIds: new Set(),
    recalledWords: [],
    unlockedTodayLeaf: false,
    remainingNewCount: 0,
    maxNewCards: 15,
    finishedWithReviews: false,
  },

  // Kuizi
  quiz: null,

  // Lidh Çiftet
  match: null,

  // Fjalori (Kërkimi)
  dictState: {
    query: "",
    ligjerata: "",
    status: "all",
  },

  // Dëgjo & Përsërit (Modalitet fokusi)
  commute: {
    open: false,
    running: false,
    words: [],
    index: 0,
    wordsHeard: 0,
    creditedDay: false,
    phase: "prompt", // "prompt" | "speak"
  },
};

function loadInitialTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore
  }
  return "dark";
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.setAttribute("data-theme", theme);
  if (metaThemeColor) {
    metaThemeColor.setAttribute("content", theme === "dark" ? "#0F1824" : "#F7F4ED");
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // ignore
  }
}

/**
 * Ndërron temën në vend (pa shkatërruar DOM-in e formularëve dhe pa humbur fokusin/tekstin).
 */
function toggleThemeInPlace() {
  const next = state.theme === "dark" ? "light" : "dark";
  applyTheme(next);
  const label = next === "dark" ? SQ.themeDarkLabel : SQ.themeLightLabel;
  const icon = themeIconSvg(next);
  appRoot.querySelectorAll('[data-action="toggle-theme"]').forEach((btn) => {
    btn.innerHTML = icon;
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
  });
}

function showToast(message, { withUndo = false } = {}) {
  if (!toastRoot) return;
  clearTimeout(toastTimer);
  const undoBtn = withUndo
    ? `<button type="button" class="toast-undo-btn" data-toast-undo="true">↩ ${escapeHtml(SQ.btnUndo)}</button>`
    : "";
  toastRoot.innerHTML = `<div class="toast"><span>${escapeHtml(message)}</span>${undoBtn}</div>`;
  toastTimer = setTimeout(() => {
    toastRoot.innerHTML = "";
  }, withUndo ? 4500 : 2400);
}

toastRoot?.addEventListener("click", (e) => {
  if (e.target.closest("[data-toast-undo]")) {
    handleUndoRating();
  }
});

/**
 * Gjendja vizuale e riprodhimit të audios (butoni aktiv + shkëlqimi i butë i tekstit arabisht).
 */
function syncAudioVisualState(wordId, rate) {
  appRoot.querySelectorAll('[data-action="play-audio"]').forEach((btn) => {
    const bWord = Number(btn.getAttribute("data-word-id"));
    const bRate = Number(btn.getAttribute("data-rate")) || 1.0;
    const isMatch = wordId !== null && bWord === wordId && Math.abs(bRate - (rate || 1.0)) < 0.05;
    btn.classList.toggle("is-playing", isMatch);
  });

  appRoot.querySelectorAll("[data-speaking-word]").forEach((el) => {
    const eWord = Number(el.getAttribute("data-speaking-word"));
    el.classList.toggle("is-speaking", wordId !== null && eWord === wordId);
  });
}

onAudioStateChange(({ wordId, rate }) => {
  syncAudioVisualState(wordId, rate);
});

function getWordById(id) {
  return state.words.find((w) => w.id === Number(id)) || null;
}

function computeFilterOptions() {
  const units = [...new Set(state.words.map((w) => w.njesia).filter(Boolean))];
  const wordsInUnit = state.filters.njesia
    ? state.words.filter((w) => w.njesia === state.filters.njesia)
    : state.words;
  const lectures = [...new Set(wordsInUnit.map((w) => w.ligjerata).filter(Boolean))];
  const wordsInLecture = state.filters.ligjerata
    ? wordsInUnit.filter((w) => w.ligjerata === state.filters.ligjerata)
    : wordsInUnit;
  const categories = [...new Set(wordsInLecture.map((w) => w.kategoria).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, "sq")
  );
  return { units, lectures, categories };
}

/**
 * Prioritizon fjalët e skaduara, të vështira dhe në mësim për Kuiz, Çiftet dhe Dëgjo & Përsërit.
 */
function prioritizePracticeWords(matching, progressMap) {
  const nowMs = Date.now();
  const dueOrHard = [];
  const learning = [];
  const other = [];

  for (const w of matching) {
    const p = progressMap.get(w.id);
    if (isWordDue(p, nowMs) || isWordHard(p)) {
      dueOrHard.push(w);
    } else if (getWordMasteryTier(p) === "learning" || getWordMasteryTier(p) === "bud") {
      learning.push(w);
    } else {
      other.push(w);
    }
  }

  return [...shuffleArray(dueOrHard), ...shuffleArray(learning), ...shuffleArray(other)];
}

async function recordPracticeDayCredit() {
  if (!state.activeProfile || !backend?.recordPracticeSession) return;
  const todayKey = formatLocalDateKey(new Date());
  if (!state.studyDateKeys.includes(todayKey)) {
    state.studyDateKeys = [todayKey, ...state.studyDateKeys];
  }
  state.familyWeekly = {
    activeDays: Math.max(1, state.familyWeekly?.activeDays || 0),
    totalReviews: (state.familyWeekly?.totalReviews || 0) + 1,
  };
  try {
    const res = await backend.recordPracticeSession(state.activeProfile.id, todayKey, 1);
    if (res?.queued) {
      state.pendingSyncCount = backend.getPendingSyncCount?.(state.activeProfile.id) || 0;
    }
  } catch {
    // ignore
  }
}

function startStudySession(mode = "srs", difficultIds = []) {
  stopAudio();
  const { newCardsPerSession } = getConfig();
  const built = buildStudySession({
    words: state.words,
    progressMap: state.progressMap,
    filters: state.filters,
    shuffle: state.shuffle,
    maxNewCards: newCardsPerSession,
    maxDueCards: 25,
    mode,
    difficultIds,
  });

  state.isFlipped = false;
  state.leximiRevealed = false;
  state.recapExpanded = false;
  state.lastActionUndo = null;
  state.studySession = {
    mode,
    queue: built.queue,
    initialTotal: built.queue.length,
    totalMatching: built.totalMatching,
    completedCount: 0,
    knownClicks: 0,
    repeatClicks: 0,
    difficultIds: new Set(),
    recalledWords: [],
    unlockedTodayLeaf: false,
    remainingNewCount: built.remainingNewCount,
    maxNewCards: newCardsPerSession,
    finishedWithReviews: false,
  };

  if (state.studyMode === "quiz") {
    startQuiz();
  } else if (state.studyMode === "match") {
    startMatchRound();
  }
}

function startQuiz(
  customWords = null,
  { isRetryPass = false, firstAttemptCorrect = 0, firstAttemptTotal = 0 } = {}
) {
  let picked;
  if (Array.isArray(customWords) && customWords.length > 0) {
    if (state.words.length < 4) {
      state.quiz = { current: null, finished: false };
      return;
    }
    picked = shuffleArray(customWords);
  } else {
    const matching = filterWords(state.words, state.filters, state.progressMap);
    if (matching.length < 4) {
      state.quiz = { current: null, finished: false };
      return;
    }
    const prioritized = prioritizePracticeWords(matching, state.progressMap);
    picked = shuffleArray(prioritized.slice(0, Math.min(10, prioritized.length)));
  }

  state.quiz = {
    queue: picked,
    index: 0,
    totalQuestions: picked.length,
    correctCount: 0,
    missedWords: [],
    isRetryPass,
    firstAttemptCorrect: isRetryPass ? firstAttemptCorrect : 0,
    firstAttemptTotal: isRetryPass ? firstAttemptTotal : picked.length,
    selectedWordId: null,
    lastCorrect: false,
    finished: false,
    current: buildMultipleChoiceQuestion(picked[0], state.words),
  };
}

function startMatchRound() {
  const matching = filterWords(state.words, state.filters, state.progressMap);
  if (matching.length < 2) {
    state.match = { words: [] };
    return;
  }
  const prioritized = prioritizePracticeWords(matching, state.progressMap);
  const roundPool = prioritized.slice(0, Math.min(12, prioritized.length));
  const round = buildMatchRound(roundPool, Math.min(5, roundPool.length));
  state.match = {
    ...round,
    selectedLeftId: null,
    selectedRightId: null,
    matchedIds: new Set(),
    wrongPair: null,
  };
}

function maybeAutoPlayCurrentCard(onReveal = false) {
  if (!state.prefs.autoAudio) return;
  if (state.screen !== "study" || !state.inFocusMode) return;
  const card = state.studySession.queue[0];
  if (!card) return;

  if (state.studyMode === "listening" && !onReveal) {
    playWordAudio(card, { rate: 1.0 });
  } else if (state.studyMode === "cards") {
    if (state.prefs.direction === "ar-sq" && !onReveal) {
      playWordAudio(card, { rate: 1.0 });
    } else if (state.prefs.direction === "sq-ar" && onReveal) {
      playWordAudio(card, { rate: 1.0 });
    }
  }
}

function attachImageFallbacks() {
  const imgs = appRoot.querySelectorAll("img[data-illustration-img]");
  imgs.forEach((img) => {
    img.addEventListener(
      "error",
      () => {
        const container = img.closest(".card-illustration, .quiz-illustration");
        const face = img.closest(".card-face");
        if (container) container.remove();
        if (face) face.classList.add("card-face--text-only");
      },
      { once: true }
    );
  });
}

function attachSwipeHandlers() {
  const scene = document.getElementById("card-scene");
  const card = document.getElementById("flashcard-3d");
  const leftBadge = document.getElementById("swipe-left");
  const rightBadge = document.getElementById("swipe-right");
  if (!scene || !card) return;

  let startX = 0;
  let startY = 0;
  let deltaX = 0;
  let tracking = false;
  let moved = false;

  const isInteractiveTarget = (el) =>
    Boolean(el?.closest?.("button, a, input, textarea, [data-no-flip]"));

  const resetCardTransform = () => {
    card.classList.remove("is-dragging");
    card.style.transform = "";
    if (leftBadge) leftBadge.style.opacity = "0";
    if (rightBadge) rightBadge.style.opacity = "0";
  };

  scene.addEventListener("pointerdown", (e) => {
    if (isInteractiveTarget(e.target)) return;
    startX = e.clientX;
    startY = e.clientY;
    deltaX = 0;
    tracking = true;
    moved = false;
  });

  scene.addEventListener("pointermove", (e) => {
    if (!tracking) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (!moved && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 12) {
      tracking = false;
      resetCardTransform();
      return;
    }

    if (Math.abs(dx) > 10) {
      moved = true;
    }
    if (!moved) return;

    deltaX = dx;
    card.classList.add("is-dragging");
    const baseRotY = state.isFlipped ? 180 : 0;
    const tilt = Math.max(-14, Math.min(14, dx / 18));
    card.style.transform = `translateX(${dx}px) rotateZ(${tilt}deg) rotateY(${baseRotY}deg)`;

    const progress = Math.min(1, Math.abs(dx) / 90);
    if (dx < 0) {
      if (leftBadge) leftBadge.style.opacity = String(progress);
      if (rightBadge) rightBadge.style.opacity = "0";
    } else {
      if (rightBadge) rightBadge.style.opacity = String(progress);
      if (leftBadge) leftBadge.style.opacity = "0";
    }
  });

  const finishDrag = (e) => {
    if (!tracking) return;
    tracking = false;

    if (moved && Math.abs(deltaX) >= 85) {
      const rating = deltaX < 0 ? "perserit" : "e_di";
      resetCardTransform();
      handleRateCard(rating);
      return;
    }

    resetCardTransform();
    if (!moved && !isInteractiveTarget(e.target)) {
      toggleFlip();
    }
  };

  scene.addEventListener("pointerup", finishDrag);
  scene.addEventListener("pointercancel", () => {
    tracking = false;
    resetCardTransform();
  });
}

function initTraceCanvas() {
  const canvas = document.getElementById("trace-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let drawing = false;
  const strokeColor = state.theme === "dark" ? "#E8C988" : "#18293A";

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 7;
  ctx.strokeStyle = strokeColor;

  const getPoint = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    const pt = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  });

  const stopDraw = () => {
    drawing = false;
  };
  canvas.addEventListener("pointerup", stopDraw);
  canvas.addEventListener("pointercancel", stopDraw);
}

/* ---------- Commute Mode (Dëgjo & Përsërit — edhe pa parë ekranin) ---------- */

function stopCommuteTimer() {
  clearTimeout(commuteTimer);
  commuteTimer = null;
}

function runCommuteStep() {
  stopCommuteTimer();
  const c = state.commute;
  if (!c.open || !c.running || c.words.length === 0) return;

  const currentWord = c.words[c.index];
  if (!currentWord) return;

  if (c.phase === "prompt") {
    // 1. Dëgjo fjalën në arabisht (dëgjim i qetë edhe pa parë ekranin), pastaj 2.4s pauzë përsëritjeje
    playWordAudio(currentWord, { rate: 1.0 }).then(() => {
      if (!state.commute.open || !state.commute.running) return;
      commuteTimer = setTimeout(async () => {
        if (!state.commute.open || !state.commute.running) return;
        state.commute.phase = "speak";
        render();
        await playWordAudio(currentWord, { rate: 0.92 });
        if (!state.commute.open || !state.commute.running) return;

        state.commute.wordsHeard++;
        if (state.commute.wordsHeard >= 5 && !state.commute.creditedDay) {
          state.commute.creditedDay = true;
          recordPracticeDayCredit();
        }

        commuteTimer = setTimeout(() => {
          if (!state.commute.open || !state.commute.running) return;
          state.commute.index = (state.commute.index + 1) % state.commute.words.length;
          state.commute.phase = "prompt";
          render();
          runCommuteStep();
        }, 2000);
      }, 2400);
    });
  }
}

function openCommuteMode() {
  const matching = filterWords(state.words, state.filters, state.progressMap);
  stopAudio();
  stopCommuteTimer();
  const ordered = state.shuffle
    ? shuffleArray(matching)
    : prioritizePracticeWords(matching, state.progressMap);
  state.commute = {
    open: true,
    running: ordered.length > 0,
    words: ordered,
    index: 0,
    wordsHeard: 0,
    creditedDay: false,
    phase: "prompt",
  };
  render();
  if (ordered.length > 0) {
    runCommuteStep();
  }
}

function closeCommuteMode({ shouldRender = false } = {}) {
  stopCommuteTimer();
  stopAudio();
  state.commute.open = false;
  state.commute.running = false;
  if (shouldRender) render();
}

function refreshActiveFocusSession(sessionMode = "srs") {
  if (state.studyMode === "commute") {
    openCommuteMode();
    return;
  }
  startStudySession(sessionMode);
}

function enterFocusMode(mode, { filters = null, sessionMode = "srs", returnTab = state.activeTab } = {}) {
  stopAudio();
  stopCommuteTimer();
  touchActivityTimestamp();
  const wasInFocus = state.inFocusMode;

  if (filters) {
    state.filters = { njesia: "", ligjerata: "", kategoria: "", smart: "", ...filters };
  }
  state.focusReturnTab = returnTab || "home";
  state.studyMode = mode;
  state.inFocusMode = true;
  state.settingsOpen = false;
  state.filterSheetOpen = false;
  state.toolsSheet = { open: false, word: null, tab: "trace" };

  if (!wasInFocus && window.history?.pushState) {
    try {
      window.history.pushState({ kursiView: "focus" }, "");
    } catch {
      // ignore
    }
  }

  if (mode === "commute") {
    openCommuteMode();
    return;
  }

  startStudySession(sessionMode);
  render();
  if (mode === "cards" || mode === "listening") {
    maybeAutoPlayCurrentCard(false);
  }
}

function exitFocusMode({ fromPopstate = false } = {}) {
  if (!state.inFocusMode) return;
  closeCommuteMode();
  state.inFocusMode = false;
  state.settingsOpen = false;
  state.filterSheetOpen = false;
  state.toolsSheet = { open: false, word: null, tab: "trace" };
  state.activeTab = state.focusReturnTab || "home";
  render();

  if (backend?.loadAllProfilesSummary) {
    backend
      .loadAllProfilesSummary()
      .then((res) => {
        if (res?.familyWeekly) {
          state.familyWeekly = res.familyWeekly;
          if (state.activeTab === "progress" && !state.inFocusMode) render();
        }
      })
      .catch(() => {});
  }

  if (!fromPopstate && window.history?.state?.kursiView === "focus") {
    try {
      window.history.back();
    } catch {
      // ignore
    }
  }
}

/* ---------- Kartela: Flip (me izolim a11y), Rate, Undo Atomik, Star, Note ---------- */

function syncCardFacesA11y(isFlipped) {
  const frontFace = document.getElementById("card-face-front");
  const backFace = document.getElementById("card-face-back");
  if (frontFace) {
    frontFace.inert = isFlipped;
    frontFace.setAttribute("aria-hidden", String(isFlipped));
  }
  if (backFace) {
    backFace.inert = !isFlipped;
    backFace.setAttribute("aria-hidden", String(!isFlipped));
  }
}

function toggleFlip() {
  if (state.screen !== "study" || !state.inFocusMode) return;
  if (state.studyMode !== "cards" && state.studyMode !== "listening") return;
  if (state.studySession.queue.length === 0) return;

  state.isFlipped = !state.isFlipped;
  const card = document.getElementById("flashcard-3d");
  if (card) {
    card.classList.toggle("is-flipped", state.isFlipped);
  }
  const focusWrap = document.getElementById("focus-workspace");
  if (focusWrap) {
    focusWrap.classList.toggle("is-card-flipped", state.isFlipped);
  }
  syncCardFacesA11y(state.isFlipped);
  if (state.isFlipped) {
    maybeAutoPlayCurrentCard(true);
  }
}

async function handleRateCard(rating) {
  const session = state.studySession;
  const currentCard = session.queue[0];
  if (!currentCard || !state.activeProfile || !backend) return;

  stopAudio();
  touchActivityTimestamp();

  const isFreePractice = session.mode === "practice_all";
  const previousRow = state.progressMap.get(currentCard.id)
    ? { ...state.progressMap.get(currentCard.id) }
    : null;

  const now = new Date();
  const todayKey = formatLocalDateKey(now);
  const hadTodayKey = state.studyDateKeys.includes(todayKey);

  // Ruaj gjendjen e plotë për "Zhbëj" (Undo) — përfshirë ditën dhe Promise e ruajtjes
  const undoEntry = {
    wordId: currentCard.id,
    previousRow,
    wasFreePractice: isFreePractice,
    todayKey,
    hadTodayKey,
    savePromise: null,
    prevSession: {
      queue: [...session.queue],
      completedCount: session.completedCount,
      knownClicks: session.knownClicks,
      repeatClicks: session.repeatClicks,
      difficultIds: new Set(session.difficultIds),
      recalledWords: [...(session.recalledWords || [])],
      unlockedTodayLeaf: session.unlockedTodayLeaf,
      finishedWithReviews: session.finishedWithReviews,
    },
  };
  state.lastActionUndo = undoEntry;

  let nextState = null;

  if (!isFreePractice) {
    nextState = reviewCard(previousRow, rating, now);
    state.progressMap.set(currentCard.id, { word_id: currentCard.id, ...nextState });
    state.progressVersion++;
    if (!hadTodayKey) {
      state.studyDateKeys = [todayKey, ...state.studyDateKeys];
      session.unlockedTodayLeaf = true;
    }
    state.familyWeekly = {
      activeDays: Math.min(7, (state.familyWeekly?.activeDays || 0) + (hadTodayKey ? 0 : 1)),
      totalReviews: (state.familyWeekly?.totalReviews || 0) + 1,
    };
  }

  if (rating === "perserit") {
    session.repeatClicks++;
    session.difficultIds.add(currentCard.id);
    session.queue = requeueCardInSession(session.queue, 0, 3);
    showToast(SQ.toastRepeat, { withUndo: true });
  } else {
    session.knownClicks++;
    session.completedCount++;
    session.queue = session.queue.slice(1);
    const intervalLabel =
      !isFreePractice && nextState ? formatIntervalSq(nextState.interval_days) : "";
    const existingIdx = session.recalledWords.findIndex((x) => x.word.id === currentCard.id);
    const recapRecord = {
      word: currentCard,
      nextIntervalLabel: intervalLabel,
      wasRepeat: session.difficultIds.has(currentCard.id),
    };
    if (existingIdx >= 0) session.recalledWords[existingIdx] = recapRecord;
    else session.recalledWords.push(recapRecord);

    showToast(
      isFreePractice ? SQ.toastKnownFree : SQ.toastKnown(intervalLabel),
      { withUndo: true }
    );
  }

  if (session.queue.length === 0) {
    session.finishedWithReviews = true;
  }

  state.isFlipped = false;
  state.leximiRevealed = false;
  render();
  if (session.queue.length > 0) {
    maybeAutoPlayCurrentCard(false);
  }

  if (!isFreePractice && nextState) {
    const savePromise = backend
      .saveCardReview(state.activeProfile.id, currentCard.id, nextState, todayKey)
      .then((res) => {
        if (res?.queued) {
          state.pendingSyncCount = backend.getPendingSyncCount?.(state.activeProfile.id) || 0;
          showToast(SQ.toastPendingSync);
        }
      })
      .catch((err) => {
        showToast(err.message || SQ.errGeneric);
      });
    undoEntry.savePromise = savePromise;
    await savePromise;
  }
}

async function handleUndoRating() {
  const undo = state.lastActionUndo;
  if (!undo || !state.activeProfile || !backend) return;

  state.lastActionUndo = null;
  state.recapExpanded = false;

  if (!undo.wasFreePractice) {
    if (undo.previousRow) {
      state.progressMap.set(undo.wordId, undo.previousRow);
    } else {
      state.progressMap.delete(undo.wordId);
    }
    state.progressVersion++;
    if (!undo.hadTodayKey) {
      state.studyDateKeys = state.studyDateKeys.filter((k) => k !== undo.todayKey);
    }
    state.familyWeekly = {
      activeDays: Math.max(
        0,
        (state.familyWeekly?.activeDays || 0) - (!undo.hadTodayKey ? 1 : 0)
      ),
      totalReviews: Math.max(0, (state.familyWeekly?.totalReviews || 0) - 1),
    };
  }

  Object.assign(state.studySession, undo.prevSession);
  state.isFlipped = false;
  state.leximiRevealed = false;
  render();
  showToast(SQ.toastUndone);

  if (!undo.wasFreePractice) {
    try {
      // Prit që saveCardReview në fluturim të përfundojë përpara se ta zhbëjmë (eliminon race condition!)
      if (undo.savePromise) {
        await undo.savePromise.catch(() => {});
      }
      await backend.restoreCardProgress(
        state.activeProfile.id,
        undo.wordId,
        undo.previousRow,
        undo.todayKey
      );
      if (backend.loadAllProfilesSummary) {
        const res = await backend.loadAllProfilesSummary();
        if (res?.familyWeekly) state.familyWeekly = res.familyWeekly;
      }
    } catch {
      // ignore
    }
  }
}

async function handleToggleStar(wordId) {
  if (!state.activeProfile || !backend) return;
  const existing = state.progressMap.get(wordId);
  const nextStarred = !Boolean(existing?.is_starred);

  const optimistic = {
    ...(existing || {
      word_id: wordId,
      repetitions: 0,
      interval_days: 0,
      stability: 1.8,
      lapses: 0,
      due_at: new Date().toISOString(),
      last_reviewed_at: null,
      personal_note: null,
    }),
    is_starred: nextStarred,
  };

  state.progressMap.set(wordId, optimistic);
  render();

  try {
    await backend.saveCardMeta(state.activeProfile.id, wordId, existing, {
      is_starred: nextStarred,
    });
  } catch (err) {
    showToast(err.message || SQ.errGeneric);
  }
}

async function handleSaveNote(wordId, noteText) {
  if (!state.activeProfile || !backend) return;
  const cleaned = noteText.trim() || null;
  const existing = state.progressMap.get(wordId);
  if ((existing?.personal_note || null) === cleaned) return;

  const optimistic = {
    ...(existing || {
      word_id: wordId,
      repetitions: 0,
      interval_days: 0,
      stability: 1.8,
      lapses: 0,
      due_at: new Date().toISOString(),
      last_reviewed_at: null,
      is_starred: false,
    }),
    personal_note: cleaned,
  };
  state.progressMap.set(wordId, optimistic);

  try {
    await backend.saveCardMeta(state.activeProfile.id, wordId, existing, {
      personal_note: cleaned,
    });
    if (cleaned) showToast(SQ.noteSaved);
  } catch (err) {
    showToast(err.message || SQ.errGeneric);
  }
}

/* ---------- Hyrja në Profil & Sinkronizimi Offline ---------- */

async function tryFlushPendingSync(profileId, { silent = true } = {}) {
  if (!profileId || !backend?.flushPendingSync) return;
  const pendingBefore = backend.getPendingSyncCount?.(profileId) || 0;
  if (pendingBefore === 0) {
    state.pendingSyncCount = 0;
    return;
  }
  try {
    const res = await backend.flushPendingSync(profileId);
    state.pendingSyncCount = res.remaining;
    if (res.flushed > 0 && !silent) {
      showToast(SQ.toastSyncFlushed);
      render();
    }
  } catch {
    state.pendingSyncCount = backend.getPendingSyncCount?.(profileId) || 0;
  }
}

async function enterProfile(profile) {
  state.activeProfile = profile;
  state.prefs = loadPrefsForProfile(profile.id);
  touchActivityTimestamp();
  try {
    localStorage.setItem(LAST_PROFILE_KEY, profile.id);
  } catch {
    // ignore
  }

  await tryFlushPendingSync(profile.id, { silent: true });

  const { progressMap, studyDateKeys } = await backend.loadProfileData(profile.id);
  state.progressMap = progressMap;
  state.progressVersion++;
  state.studyDateKeys = studyDateKeys;
  state.pendingSyncCount = backend.getPendingSyncCount?.(profile.id) || 0;
  state.filters = { njesia: "", ligjerata: "", kategoria: "", smart: "" };
  state.activeTab = "home";
  state.inFocusMode = false;
  state.focusReturnTab = "home";
  state.filterSheetOpen = false;
  state.toolsSheet = { open: false, word: null, tab: "trace" };
  state.studyMode = "cards";

  const { units } = computeCurriculumBreakdown(state.words, state.progressMap);
  state.expandedUnits = new Set(units[0] ? [units[0].njesia] : []);

  startStudySession("srs");
  state.screen = "study";
  render();
}

async function loadPostAuthData() {
  const [wordsResult, profiles, summaryRes, cognates] = await Promise.all([
    backend.loadWords(),
    backend.listProfiles(),
    backend.loadAllProfilesSummary(),
    loadCognatesMap(),
  ]);

  state.words = wordsResult.words;
  state.fromFallback = wordsResult.fromFallback;
  state.cognates = cognates || {};
  state.profiles = profiles;
  state.profileSummaries = summaryRes.byProfile || new Map();
  state.familyWeekly = summaryRes.familyWeekly || { activeDays: 0, totalReviews: 0 };
  state.editingProfile = null;
  state.profileError = "";

  let savedId = null;
  let lastActiveTs = 0;
  try {
    savedId = localStorage.getItem(LAST_PROFILE_KEY);
    lastActiveTs = Number(localStorage.getItem(LAST_ACTIVE_TS_KEY) || 0);
  } catch {
    // ignore
  }

  // Nëse ka vetëm 1 profil -> hyr menjëherë pa fërkim.
  // Nëse familja ndan pajisjen (>1 profil) dhe kanë kaluar >30 min -> pyet "Kush po studion sot?"
  const isMultiProfileIdle =
    profiles.length > 1 && lastActiveTs > 0 && Date.now() - lastActiveTs > MULTI_PROFILE_IDLE_MS;

  const remembered = profiles.find((p) => p.id === savedId);
  if (remembered && !isMultiProfileIdle) {
    await enterProfile(remembered);
    return;
  }

  if (profiles.length === 1) {
    await enterProfile(profiles[0]);
    return;
  }

  state.screen = "profiles";
  render();
}

async function openProfilesScreen() {
  stopAudio();
  closeCommuteMode();
  state.inFocusMode = false;
  state.settingsOpen = false;
  state.filterSheetOpen = false;
  state.toolsSheet = { open: false, word: null, tab: "trace" };
  state.editingProfile = null;
  state.profileError = "";
  try {
    const [profiles, summaryRes] = await Promise.all([
      backend.listProfiles(),
      backend.loadAllProfilesSummary(),
    ]);
    state.profiles = profiles;
    state.profileSummaries = summaryRes.byProfile || new Map();
    state.familyWeekly = summaryRes.familyWeekly || { activeDays: 0, totalReviews: 0 };
  } catch {
    // ignore
  }
  state.screen = "profiles";
  render();
}

function focusInvalidAuthField(fieldName) {
  const idMap = {
    email: state.authMode === "forgot" ? "forgot-email" : "auth-email",
    password: state.authMode === "recovery" ? "new-password" : "auth-password",
    passwordConfirm:
      state.authMode === "recovery" ? "new-password-confirm" : "auth-password-confirm",
    classCode: "auth-class-code",
  };
  const el = document.getElementById(idMap[fieldName]);
  if (el) el.focus();
}

function render() {
  const showBottomNav = state.screen === "study" && !state.inFocusMode;
  const showFocus = state.screen === "study" && state.inFocusMode;
  document.body.classList.toggle("has-bottom-nav", showBottomNav);
  document.body.classList.toggle("is-focus-mode", showFocus);

  if (state.screen === "setup") {
    appRoot.innerHTML = renderSetupScreen({ theme: state.theme });
    return;
  }

  if (state.screen === "auth") {
    appRoot.innerHTML = renderAuthScreen({
      theme: state.theme,
      mode: state.authMode,
      error: state.authError,
      fieldError: state.authFieldError,
      notice: state.authNotice,
      busy: state.authBusy,
      pendingEmail: state.pendingEmail,
      draft: state.authDraft,
      previewOpen: state.authPreviewOpen,
      previewFlipped: state.authPreviewFlipped,
    });
    if (state.authFieldError) {
      focusInvalidAuthField(state.authFieldError);
    }
    return;
  }

  if (state.screen === "profiles") {
    appRoot.innerHTML = renderProfilesScreen({
      theme: state.theme,
      profiles: state.profiles,
      summaries: state.profileSummaries,
      familyWeekly: state.familyWeekly,
      editingProfile: state.editingProfile,
      error: state.profileError,
      busy: state.profileBusy,
      maxProfiles: getConfig().maxProfilesPerAccount,
      isDemo: Boolean(backend?.isDemo),
    });
    return;
  }

  if (state.screen === "study" && state.activeProfile) {
    const stats = computeProfileStats({
      words: state.words,
      progressMap: state.progressMap,
      studyDateKeys: state.studyDateKeys,
    });
    const filterOptions = computeFilterOptions();
    const { newCardsPerSession } = getConfig();

    const activeEl = document.activeElement;
    const preserveSearchFocus = activeEl?.id === "dict-search-input";
    const selStart = preserveSearchFocus ? activeEl.selectionStart : null;

    appRoot.innerHTML = renderMainApp({
      theme: state.theme,
      profile: state.activeProfile,
      profilesCount: state.profiles.length,
      progressVersion: state.progressVersion,
      isDemo: Boolean(backend?.isDemo),
      fromFallback: state.fromFallback,
      pendingSyncCount: state.pendingSyncCount,
      activeTab: state.activeTab,
      inFocusMode: state.inFocusMode,
      focusReturnTab: state.focusReturnTab,
      studyMode: state.studyMode,
      settingsOpen: state.settingsOpen,
      filterSheetOpen: state.filterSheetOpen,
      expandedUnits: state.expandedUnits,
      toolsSheet: state.toolsSheet,
      prefs: state.prefs,
      stats,
      familyWeekly: state.familyWeekly,
      words: state.words,
      progressMap: state.progressMap,
      cognates: state.cognates,
      filters: state.filters,
      filterOptions,
      shuffle: state.shuffle,
      session: state.studySession,
      recapExpanded: state.recapExpanded,
      isFlipped: state.isFlipped,
      leximiRevealed: state.leximiRevealed,
      quiz: state.quiz,
      match: state.match,
      dictState: state.dictState,
      commute: state.commute,
      canUndo: Boolean(state.lastActionUndo),
      maxNewCards: newCardsPerSession,
    });

    if (preserveSearchFocus) {
      const searchEl = document.getElementById("dict-search-input");
      if (searchEl) {
        searchEl.focus();
        if (selStart !== null) {
          searchEl.setSelectionRange(selStart, selStart);
        }
      }
    }

    attachImageFallbacks();
    if (state.inFocusMode && (state.studyMode === "cards" || state.studyMode === "listening")) {
      attachSwipeHandlers();
    }
    if (state.toolsSheet.open && state.toolsSheet.tab === "trace") {
      initTraceCanvas();
    }
  }
}

function updateDictionaryResultsInPlace() {
  const slot = document.getElementById("dict-results-slot");
  if (!slot) {
    render();
    return;
  }
  slot.innerHTML = renderDictionaryResults({
    words: state.words,
    progressMap: state.progressMap,
    cognates: state.cognates,
    dictState: state.dictState,
    prefs: state.prefs,
  });

  // Përditëso butonin "✕" brenda kutisë së kërkimit
  const box = document.querySelector(".dict-search-box");
  if (box) {
    let clearBtn = box.querySelector(".dict-search-clear");
    if (state.dictState.query && !clearBtn) {
      clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "dict-search-clear";
      clearBtn.setAttribute("data-action", "dict-clear-query");
      clearBtn.setAttribute("aria-label", SQ.traceClear);
      clearBtn.textContent = "✕";
      box.appendChild(clearBtn);
    } else if (!state.dictState.query && clearBtn) {
      clearBtn.remove();
    }
  }
}

/* ---------- Ngjarjet (Click, Input, Change, Submit, Tastierë) ---------- */

appRoot.addEventListener("click", async (e) => {
  if (
    state.settingsOpen &&
    !e.target.closest("#settings-popover") &&
    !e.target.closest('[data-action="toggle-settings"]')
  ) {
    state.settingsOpen = false;
    render();
    return;
  }

  const target = e.target.closest("[data-action]");
  if (!target) return;

  const action = target.getAttribute("data-action");

  if (
    (action === "close-filter-sheet" ||
      action === "close-tools-sheet" ||
      action === "close-auth-preview") &&
    target.classList.contains("sheet-backdrop") &&
    e.target.closest("[data-stop-backdrop]")
  ) {
    return;
  }

  if (action === "toggle-theme") {
    toggleThemeInPlace();
    return;
  }

  if (action === "toggle-settings") {
    e.stopPropagation();
    state.settingsOpen = !state.settingsOpen;
    render();
    return;
  }

  if (action === "set-pref") {
    e.stopPropagation();
    const key = target.getAttribute("data-pref");
    const val = target.getAttribute("data-value");
    if (key === "autoAudio") {
      state.prefs.autoAudio = val === "true";
    } else if (key) {
      state.prefs[key] = val;
    }
    savePrefsForProfile(state.activeProfile?.id, state.prefs);
    render();
    return;
  }

  if (action === "switch-tab") {
    stopAudio();
    touchActivityTimestamp();
    const nextTab = target.getAttribute("data-tab") || "home";
    state.activeTab = nextTab;
    state.inFocusMode = false;
    state.settingsOpen = false;
    state.filterSheetOpen = false;
    render();

    if (nextTab === "progress" && backend?.loadAllProfilesSummary) {
      backend
        .loadAllProfilesSummary()
        .then((res) => {
          if (res?.familyWeekly) {
            state.familyWeekly = res.familyWeekly;
            if (state.activeTab === "progress" && !state.inFocusMode) render();
          }
        })
        .catch(() => {});
    }
    return;
  }

  if (action === "scroll-to-branches") {
    const el = document.getElementById("progress-lectures-section");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }

  if (action === "enter-focus") {
    const mode = target.getAttribute("data-mode") || "cards";
    const sessionMode = target.getAttribute("data-session-mode") || "srs";
    enterFocusMode(mode, { sessionMode, returnTab: state.activeTab });
    return;
  }

  if (action === "clear-filter-and-start") {
    state.filters = { njesia: "", ligjerata: "", kategoria: "", smart: "" };
    state.shuffle = false;
    enterFocusMode("cards", { sessionMode: "srs", returnTab: "home" });
    return;
  }

  if (action === "exit-focus") {
    exitFocusMode();
    return;
  }

  if (action === "reveal-card") {
    e.stopPropagation();
    toggleFlip();
    return;
  }

  if (action === "start-weekly") {
    const lecture = target.getAttribute("data-lecture") || "";
    const sessionMode = target.getAttribute("data-session-mode") || "srs";
    enterFocusMode("cards", {
      filters: { ligjerata: lecture },
      sessionMode,
      returnTab: "home",
    });
    return;
  }

  if (action === "warmup-weekly-audio") {
    const lecture = target.getAttribute("data-lecture") || "";
    enterFocusMode("commute", {
      filters: { ligjerata: lecture },
      returnTab: "home",
    });
    return;
  }

  if (action === "launch-smart") {
    const smart = target.getAttribute("data-smart") || "";
    enterFocusMode("cards", {
      filters: { smart },
      sessionMode: "srs",
      returnTab: "progress",
    });
    return;
  }

  if (action === "launch-lecture") {
    const lecture = target.getAttribute("data-lecture") || "";
    const sessionMode = target.getAttribute("data-session-mode") || "srs";
    enterFocusMode("cards", {
      filters: { ligjerata: lecture },
      sessionMode,
      returnTab: "progress",
    });
    return;
  }

  if (action === "open-filter-sheet") {
    state.settingsOpen = false;
    if (state.expandedUnits.size === 0) {
      const { units } = computeCurriculumBreakdown(state.words, state.progressMap);
      if (units[0]) state.expandedUnits.add(units[0].njesia);
    }
    state.filterSheetOpen = true;
    render();
    return;
  }

  if (action === "close-filter-sheet") {
    state.filterSheetOpen = false;
    render();
    return;
  }

  if (action === "toggle-filter-unit") {
    const unit = target.getAttribute("data-unit") || "";
    if (unit) {
      if (state.expandedUnits.has(unit)) state.expandedUnits.delete(unit);
      else state.expandedUnits.add(unit);
      render();
    }
    return;
  }

  if (action === "pick-filter-quick") {
    const quick = target.getAttribute("data-quick");
    if (quick === "all") {
      state.filters = { njesia: "", ligjerata: "", kategoria: "", smart: "" };
    } else if (quick === "weekly") {
      const lec = target.getAttribute("data-lecture") || "";
      state.filters = { njesia: "", ligjerata: lec, kategoria: "", smart: "" };
    } else if (quick === "starred" || quick === "hard") {
      state.filters.smart = state.filters.smart === quick ? "" : quick;
    }
    if (state.inFocusMode) refreshActiveFocusSession("srs");
    render();
    return;
  }

  if (action === "pick-filter-unit") {
    const unit = target.getAttribute("data-unit") || "";
    if (state.filters.njesia === unit && !state.filters.ligjerata) {
      state.filters.njesia = "";
    } else {
      state.filters.njesia = unit;
      state.filters.ligjerata = "";
    }
    if (state.inFocusMode) refreshActiveFocusSession("srs");
    render();
    return;
  }

  if (action === "pick-filter-lecture") {
    const lec = target.getAttribute("data-lecture") || "";
    const unit = target.getAttribute("data-unit") || "";
    if (state.filters.ligjerata === lec) {
      state.filters.ligjerata = "";
    } else {
      state.filters.njesia = unit;
      state.filters.ligjerata = lec;
    }
    if (state.inFocusMode) refreshActiveFocusSession("srs");
    render();
    return;
  }

  if (action === "pick-filter-category") {
    const cat = target.getAttribute("data-category") || "";
    state.filters.kategoria = state.filters.kategoria === cat ? "" : cat;
    if (state.inFocusMode) refreshActiveFocusSession("srs");
    render();
    return;
  }

  if (action === "open-tools-sheet") {
    e.stopPropagation();
    const card = state.studySession.queue[0] || null;
    if (!card) return;
    const tab = target.getAttribute("data-tab") || "trace";
    state.settingsOpen = false;
    state.toolsSheet = { open: true, word: card, tab };
    render();
    if (tab === "note") {
      document.getElementById("sheet-note-input")?.focus();
    }
    return;
  }

  if (action === "set-tools-tab") {
    const tab = target.getAttribute("data-tab") || "trace";
    const noteEl = document.getElementById("sheet-note-input");
    if (noteEl && state.toolsSheet.word) {
      await handleSaveNote(state.toolsSheet.word.id, noteEl.value);
    }
    state.toolsSheet.tab = tab;
    render();
    if (tab === "note") {
      document.getElementById("sheet-note-input")?.focus();
    }
    return;
  }

  if (action === "close-tools-sheet") {
    const noteEl = document.getElementById("sheet-note-input");
    if (noteEl && state.toolsSheet.word) {
      await handleSaveNote(state.toolsSheet.word.id, noteEl.value);
    }
    state.toolsSheet = { open: false, word: null, tab: "trace" };
    render();
    return;
  }

  if (action === "play-audio") {
    e.stopPropagation();
    const wordId = Number(target.getAttribute("data-word-id"));
    const rate = Number(target.getAttribute("data-rate")) || 1.0;
    const word = getWordById(wordId);
    if (word) {
      playWordAudio(word, { rate });
    }
    return;
  }

  if (action === "toggle-star") {
    e.stopPropagation();
    const wordId = Number(target.getAttribute("data-word-id"));
    if (wordId) await handleToggleStar(wordId);
    return;
  }

  if (action === "reveal-leximi") {
    e.stopPropagation();
    state.leximiRevealed = true;
    render();
    return;
  }

  if (action === "undo-rating") {
    e.stopPropagation();
    await handleUndoRating();
    return;
  }

  if (action === "toggle-recap-expand") {
    state.recapExpanded = !state.recapExpanded;
    render();
    return;
  }

  if (action === "clear-trace") {
    const canvas = document.getElementById("trace-canvas");
    if (canvas) {
      const ctx = canvas.getContext("2d");
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    return;
  }

  if (action === "toggle-trace-guide") {
    const guide = document.getElementById("trace-guide");
    const btn = document.getElementById("btn-trace-guide");
    if (guide && btn) {
      const hidden = guide.classList.toggle("is-hidden");
      btn.textContent = hidden ? SQ.traceShowGuide : SQ.traceHideGuide;
    }
    return;
  }

  if (action === "toggle-commute-run") {
    state.commute.running = !state.commute.running;
    if (state.commute.running) {
      render();
      runCommuteStep();
    } else {
      stopCommuteTimer();
      stopAudio();
      render();
    }
    return;
  }

  if (action === "answer-quiz") {
    if (!state.quiz || state.quiz.selectedWordId !== null) return;
    const chosenId = Number(target.getAttribute("data-word-id"));
    const targetWord = state.quiz.current.target;
    const isCorrect = chosenId === targetWord.id;
    state.quiz.selectedWordId = chosenId;
    state.quiz.lastCorrect = isCorrect;
    if (isCorrect) {
      state.quiz.correctCount++;
    } else if (!state.quiz.isRetryPass) {
      if (!state.quiz.missedWords.some((w) => w.id === targetWord.id)) {
        state.quiz.missedWords.push(targetWord);
      }
    }
    if (state.prefs.autoAudio) {
      playWordAudio(targetWord, { rate: 1.0 });
    }
    render();
    return;
  }

  if (action === "next-quiz") {
    if (!state.quiz) return;
    state.quiz.index++;
    if (state.quiz.index >= state.quiz.queue.length) {
      state.quiz.finished = true;
      recordPracticeDayCredit();
    } else {
      state.quiz.selectedWordId = null;
      state.quiz.current = buildMultipleChoiceQuestion(
        state.quiz.queue[state.quiz.index],
        state.words
      );
    }
    render();
    return;
  }

  if (action === "retry-missed-quiz") {
    if (!state.quiz || !state.quiz.missedWords?.length) return;
    const missed = [...state.quiz.missedWords];
    const firstOk = state.quiz.correctCount;
    const firstTot = state.quiz.totalQuestions;
    startQuiz(missed, {
      isRetryPass: true,
      firstAttemptCorrect: firstOk,
      firstAttemptTotal: firstTot,
    });
    render();
    return;
  }

  if (action === "restart-quiz") {
    startQuiz();
    render();
    return;
  }

  if (action === "pick-match-left" || action === "pick-match-right") {
    if (!state.match) return;
    const wordId = Number(target.getAttribute("data-word-id"));
    state.match.wrongPair = null;

    if (action === "pick-match-left") {
      state.match.selectedLeftId = wordId;
      const w = getWordById(wordId);
      if (w) playWordAudio(w, { rate: 1.0 });
    } else {
      state.match.selectedRightId = wordId;
    }

    if (state.match.selectedLeftId && state.match.selectedRightId) {
      if (state.match.selectedLeftId === state.match.selectedRightId) {
        state.match.matchedIds.add(state.match.selectedLeftId);
        state.match.selectedLeftId = null;
        state.match.selectedRightId = null;
        if (state.match.matchedIds.size >= state.match.words.length) {
          recordPracticeDayCredit();
        }
      } else {
        state.match.wrongPair = {
          leftId: state.match.selectedLeftId,
          rightId: state.match.selectedRightId,
        };
        state.match.selectedLeftId = null;
        state.match.selectedRightId = null;
      }
    }
    render();
    return;
  }

  if (action === "restart-match") {
    startMatchRound();
    render();
    return;
  }

  if (action === "dict-status") {
    state.dictState.status = target.getAttribute("data-status") || "all";
    render();
    return;
  }

  if (action === "dict-clear-query") {
    state.dictState.query = "";
    const input = document.getElementById("dict-search-input");
    if (input) {
      input.value = "";
      input.focus();
    }
    updateDictionaryResultsInPlace();
    return;
  }

  if (action === "dict-reset-scope") {
    state.dictState.ligjerata = "";
    state.dictState.status = "all";
    render();
    return;
  }

  if (action === "dict-reset-all") {
    state.dictState = { query: "", ligjerata: "", status: "all" };
    render();
    return;
  }

  if (action === "print-dictionary") {
    window.print();
    return;
  }

  if (action === "enter-demo") {
    backend = createDemoBackend();
    await loadPostAuthData();
    return;
  }

  if (action === "auth-mode") {
    state.authMode = target.getAttribute("data-mode") || "login";
    state.authError = "";
    state.authFieldError = "";
    state.authNotice = "";
    render();
    return;
  }

  if (action === "open-auth-preview") {
    state.authPreviewOpen = true;
    state.authPreviewFlipped = false;
    render();
    return;
  }

  if (action === "close-auth-preview") {
    stopAudio();
    state.authPreviewOpen = false;
    state.authPreviewFlipped = false;
    render();
    return;
  }

  if (action === "toggle-auth-preview-flip") {
    state.authPreviewFlipped = !state.authPreviewFlipped;
    render();
    return;
  }

  if (action === "play-preview-audio") {
    playWordAudio(
      { id: 3, arabisht: "دَرْس", audioUrl: "./audio/003.mp3?v=4" },
      { rate: 1.0 }
    );
    return;
  }

  if (action === "resend-confirmation") {
    if (!state.pendingEmail || state.authBusy) return;
    state.authBusy = true;
    state.authError = "";
    state.authFieldError = "";
    render();
    try {
      await backend.resendConfirmation(state.pendingEmail);
      state.authNotice = SQ.resendSentMsg;
    } catch (err) {
      state.authError = err.message || SQ.errGeneric;
    } finally {
      state.authBusy = false;
      render();
    }
    return;
  }

  if (action === "logout") {
    stopAudio();
    closeCommuteMode();
    try {
      await backend.signOut();
    } finally {
      state.sessionUser = null;
      state.activeProfile = null;
      state.authMode = "login";
      state.authError = "";
      state.authFieldError = "";
      state.authNotice = "";
      state.authDraft = { email: "", classCode: "" };
      state.screen = "auth";
      render();
    }
    return;
  }

  if (action === "open-profiles") {
    await openProfilesScreen();
    return;
  }

  if (action === "new-profile") {
    const usedColors = new Set(state.profiles.map((p) => p.accent_color));
    const nextColor =
      PROFILE_COLORS.find((c) => !usedColors.has(c.hex))?.hex || PROFILE_COLORS[0].hex;
    state.editingProfile = { id: null, display_name: "", accent_color: nextColor };
    state.profileError = "";
    render();
    return;
  }

  if (action === "cancel-profile-edit") {
    state.editingProfile = null;
    state.profileError = "";
    render();
    return;
  }

  if (action === "pick-color") {
    const color = target.getAttribute("data-color");
    if (color) {
      const nameInput = document.getElementById("profile-name-input");
      const currentName = nameInput ? nameInput.value : state.editingProfile?.display_name || "";
      if (!state.editingProfile) {
        state.editingProfile = { id: null, display_name: currentName, accent_color: color };
      } else {
        state.editingProfile.display_name = currentName;
        state.editingProfile.accent_color = color;
      }
      const hidden = document.getElementById("profile-color-input");
      if (hidden) hidden.value = color;
      appRoot.querySelectorAll(".color-swatch").forEach((sw) => {
        sw.classList.toggle("is-selected", sw.getAttribute("data-color") === color);
      });
    }
    return;
  }

  if (action === "edit-profile") {
    e.stopPropagation();
    const pid = target.getAttribute("data-profile-id");
    const found = state.profiles.find((p) => p.id === pid);
    if (found) {
      state.editingProfile = { ...found };
      state.profileError = "";
      render();
    }
    return;
  }

  if (action === "delete-profile") {
    e.stopPropagation();
    const pid = target.getAttribute("data-profile-id");
    if (!pid) return;
    if (!window.confirm(SQ.profileDeleteConfirm)) return;
    try {
      await backend.deleteProfile(pid);
      state.profiles = state.profiles.filter((p) => p.id !== pid);
      if (state.activeProfile?.id === pid) state.activeProfile = null;
      render();
    } catch (err) {
      state.profileError = err.message || SQ.errGeneric;
      render();
    }
    return;
  }

  if (action === "select-profile") {
    const pid = target.getAttribute("data-profile-id");
    const found = state.profiles.find((p) => p.id === pid);
    if (found) await enterProfile(found);
    return;
  }

  if (action === "toggle-shuffle") {
    state.shuffle = !state.shuffle;
    if (state.inFocusMode) refreshActiveFocusSession("srs");
    render();
    return;
  }

  if (action === "rate") {
    e.stopPropagation();
    const rating = target.getAttribute("data-rating");
    if (rating === "perserit" || rating === "e_di") {
      await handleRateCard(rating);
    }
    return;
  }

  if (action === "repeat-difficult") {
    startStudySession("difficult", [...state.studySession.difficultIds]);
    render();
    return;
  }

  if (action === "continue-new") {
    startStudySession("srs");
    render();
    return;
  }

  if (action === "restart-all") {
    startStudySession("practice_all");
    render();
    return;
  }

  if (action === "reset-filters") {
    state.filters = { njesia: "", ligjerata: "", kategoria: "", smart: "" };
    state.shuffle = false;
    if (state.inFocusMode) refreshActiveFocusSession("srs");
    render();
    return;
  }
});

appRoot.addEventListener("input", (e) => {
  if (e.target.id === "dict-search-input") {
    state.dictState.query = e.target.value;
    updateDictionaryResultsInPlace();
    return;
  }

  if (state.screen === "auth") {
    if (e.target.name === "email") {
      state.authDraft.email = e.target.value;
    } else if (e.target.name === "classCode") {
      state.authDraft.classCode = e.target.value;
    }
    if (state.authFieldError && e.target.name === state.authFieldError) {
      state.authFieldError = "";
      state.authError = "";
      e.target.classList.remove("is-invalid");
      e.target.removeAttribute("aria-invalid");
      const errEl = document.getElementById("auth-field-error");
      if (errEl) errEl.remove();
    }
    return;
  }

  if (state.screen === "profiles" && e.target.id === "profile-name-input") {
    if (!state.editingProfile) {
      state.editingProfile = {
        id: null,
        display_name: e.target.value,
        accent_color: PROFILE_COLORS[0].hex,
      };
    } else {
      state.editingProfile.display_name = e.target.value;
    }
  }
});

appRoot.addEventListener("change", (e) => {
  if (e.target.id === "dict-lecture-select") {
    state.dictState.ligjerata = e.target.value;
    render();
    return;
  }

  const noteInput = e.target.closest("input[data-note-word-id], textarea[data-note-word-id]");
  if (noteInput) {
    const wid = Number(noteInput.getAttribute("data-note-word-id"));
    handleSaveNote(wid, noteInput.value);
  }
});

appRoot.addEventListener("submit", async (e) => {
  const form = e.target;
  if (!form || !form.id) return;
  e.preventDefault();

  const fd = new FormData(form);

  if (form.id === "login-form") {
    const email = String(fd.get("email") || "").trim();
    const password = String(fd.get("password") || "");
    state.authDraft.email = email;

    if (!email || !email.includes("@")) {
      state.authError = SQ.errEmailRequired;
      state.authFieldError = "email";
      render();
      return;
    }
    if (password.length < 6) {
      state.authError = SQ.errPasswordShort;
      state.authFieldError = "password";
      render();
      return;
    }

    state.authBusy = true;
    state.authError = "";
    state.authFieldError = "";
    render();
    try {
      const data = await backend.signIn(email, password);
      state.sessionUser = data.user;
      state.authDraft = { email: "", classCode: "" };
      await loadPostAuthData();
    } catch (err) {
      state.authError = err.message || SQ.errGeneric;
      state.authFieldError = "";
      render();
    } finally {
      state.authBusy = false;
      if (state.screen === "auth") render();
    }
    return;
  }

  if (form.id === "signup-form") {
    const email = String(fd.get("email") || "").trim();
    const password = String(fd.get("password") || "");
    const passwordConfirm = String(fd.get("passwordConfirm") || "");
    const classCode = String(fd.get("classCode") || "").trim();
    state.authDraft.email = email;
    state.authDraft.classCode = classCode;

    if (!email || !email.includes("@")) {
      state.authError = SQ.errEmailRequired;
      state.authFieldError = "email";
      render();
      return;
    }
    if (password.length < 6) {
      state.authError = SQ.errPasswordShort;
      state.authFieldError = "password";
      render();
      return;
    }
    if (password !== passwordConfirm) {
      state.authError = SQ.errPasswordMismatch;
      state.authFieldError = "passwordConfirm";
      render();
      return;
    }
    if (!classCode) {
      state.authError = SQ.errClassCodeRequired;
      state.authFieldError = "classCode";
      render();
      return;
    }

    state.authBusy = true;
    state.authError = "";
    state.authFieldError = "";
    render();
    try {
      const data = await backend.signUp(email, password, classCode);
      state.authDraft = { email: "", classCode: "" };
      if (data.session) {
        state.sessionUser = data.user;
        await loadPostAuthData();
      } else {
        state.pendingEmail = email;
        state.authMode = "verify";
        state.authNotice = "";
        render();
      }
    } catch (err) {
      state.authError = err.message || SQ.errGeneric;
      state.authFieldError = "";
      render();
    } finally {
      state.authBusy = false;
      if (state.screen === "auth") render();
    }
    return;
  }

  if (form.id === "forgot-form") {
    const email = String(fd.get("email") || "").trim();
    state.authDraft.email = email;
    if (!email || !email.includes("@")) {
      state.authError = SQ.errEmailRequired;
      state.authFieldError = "email";
      render();
      return;
    }
    state.authBusy = true;
    state.authError = "";
    state.authFieldError = "";
    render();
    try {
      await backend.requestPasswordReset(email);
      state.authNotice = SQ.resetSentMsg;
    } catch (err) {
      state.authError = err.message || SQ.errGeneric;
    } finally {
      state.authBusy = false;
      render();
    }
    return;
  }

  if (form.id === "recovery-form") {
    const password = String(fd.get("password") || "");
    const passwordConfirm = String(fd.get("passwordConfirm") || "");
    if (password.length < 6) {
      state.authError = SQ.errPasswordShort;
      state.authFieldError = "password";
      render();
      return;
    }
    if (password !== passwordConfirm) {
      state.authError = SQ.errPasswordMismatch;
      state.authFieldError = "passwordConfirm";
      render();
      return;
    }
    state.authBusy = true;
    state.authError = "";
    state.authFieldError = "";
    render();
    try {
      await backend.updatePassword(password);
      showToast(SQ.recoverySuccessMsg);
      await loadPostAuthData();
    } catch (err) {
      state.authError = err.message || SQ.errGeneric;
      render();
    } finally {
      state.authBusy = false;
      if (state.screen === "auth") render();
    }
    return;
  }

  if (form.id === "profile-form") {
    const profileId = String(fd.get("profileId") || "").trim();
    const displayName = String(fd.get("displayName") || "").trim();
    const accentColor = String(fd.get("accentColor") || PROFILE_COLORS[0].hex).trim();

    if (!displayName) {
      state.profileError = SQ.errProfileNameRequired;
      render();
      document.getElementById("profile-name-input")?.focus();
      return;
    }

    state.profileBusy = true;
    state.profileError = "";
    render();
    try {
      let saved;
      if (profileId) {
        saved = await backend.updateProfile(profileId, displayName, accentColor);
        state.profiles = state.profiles.map((p) => (p.id === saved.id ? saved : p));
        state.editingProfile = null;
        render();
      } else {
        saved = await backend.createProfile(displayName, accentColor);
        state.profiles = [...state.profiles, saved];
        state.editingProfile = null;
        await enterProfile(saved);
      }
    } catch (err) {
      state.profileError = err.message || SQ.errGeneric;
      render();
    } finally {
      state.profileBusy = false;
      if (state.screen === "profiles") render();
    }
  }
});

window.addEventListener("popstate", () => {
  if (state.toolsSheet.open) {
    state.toolsSheet = { open: false, word: null, tab: "trace" };
    render();
    return;
  }
  if (state.filterSheetOpen) {
    state.filterSheetOpen = false;
    render();
    return;
  }
  if (state.inFocusMode) {
    exitFocusMode({ fromPopstate: true });
  }
});

window.addEventListener("online", () => {
  if (state.activeProfile) {
    tryFlushPendingSync(state.activeProfile.id, { silent: false });
  }
});

document.addEventListener("keydown", (e) => {
  if (state.screen === "auth" && e.key === "Escape" && state.authPreviewOpen) {
    stopAudio();
    state.authPreviewOpen = false;
    render();
    return;
  }

  if (state.screen !== "study") return;

  if (e.key === "Escape") {
    if (state.toolsSheet.open) {
      state.toolsSheet = { open: false, word: null, tab: "trace" };
      render();
      return;
    }
    if (state.filterSheetOpen) {
      state.filterSheetOpen = false;
      render();
      return;
    }
    if (state.settingsOpen) {
      state.settingsOpen = false;
      render();
      return;
    }
    if (state.inFocusMode) {
      exitFocusMode();
      return;
    }
  }

  if (!state.inFocusMode || state.toolsSheet.open || state.filterSheetOpen) return;

  const tag = (e.target?.tagName || "").toLowerCase();
  if (tag === "input" || tag === "select" || tag === "textarea") return;

  if ((e.key === "z" || e.key === "Z") && state.lastActionUndo) {
    e.preventDefault();
    handleUndoRating();
    return;
  }

  if (state.studyMode !== "cards" && state.studyMode !== "listening") return;
  if (state.studySession.queue.length === 0) return;

  // KA-02: Mos e kap Space kur fokusi është mbi një buton (p.sh. 0.75× Ngadalë ose Ylli)
  if (e.code === "Space") {
    if (e.target?.closest?.("button, a, [role='button']")) return;
    e.preventDefault();
    toggleFlip();
  } else if (e.key === "ArrowLeft") {
    e.preventDefault();
    handleRateCard("perserit");
  } else if (e.key === "ArrowRight") {
    e.preventDefault();
    handleRateCard("e_di");
  } else if (e.key === "r" || e.key === "R") {
    e.preventDefault();
    playWordAudio(state.studySession.queue[0], { rate: 1.0 });
  } else if (e.key === "s" || e.key === "S") {
    e.preventDefault();
    playWordAudio(state.studySession.queue[0], { rate: 0.75 });
  }
});

/* ---------- Nisja & Service Worker (Offline PWA) ---------- */

function registerServiceWorker() {
  if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
}

async function boot() {
  applyTheme(state.theme);
  registerServiceWorker();

  const params = new URLSearchParams(window.location.search);
  const isLocalHost =
    window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";
  if (!isSupabaseConfigured() || (isLocalHost && params.get("prove") === "1")) {
    if (params.get("prove") === "1") {
      backend = createDemoBackend();
      await loadPostAuthData();
      return;
    }
    state.screen = "setup";
    render();
    return;
  }

  backend = createSupabaseBackend();

  backend.onAuthStateChange(async (event, session) => {
    if (event === "PASSWORD_RECOVERY") {
      state.sessionUser = session?.user || null;
      state.authMode = "recovery";
      state.authError = "";
      state.authFieldError = "";
      state.authNotice = "";
      state.screen = "auth";
      render();
    } else if (event === "SIGNED_OUT") {
      state.sessionUser = null;
      state.activeProfile = null;
      state.screen = "auth";
      state.authMode = "login";
      render();
    }
  });

  try {
    const session = await backend.getSession();
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (hashParams.get("type") === "recovery") {
      state.sessionUser = session?.user || null;
      state.authMode = "recovery";
      state.screen = "auth";
      render();
      return;
    }

    if (session?.user) {
      state.sessionUser = session.user;
      await loadPostAuthData();
    } else {
      state.screen = "auth";
      state.authMode = "login";
      render();
    }
  } catch (err) {
    state.screen = "auth";
    state.authError = err.message || SQ.errGeneric;
    render();
  }
}

window.addEventListener("DOMContentLoaded", boot);
