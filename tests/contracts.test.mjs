import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderAuthScreen, renderMainApp } from "../app/js/components.js";
import { createDemoBackend } from "../app/js/storage-client.js";
import { SQ } from "../app/js/i18n-sq.js";
import { formatLocalDateKey, reviewCard } from "../app/js/srs.js";

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../app");

function makeBaseMainAppArgs(overrides = {}) {
  const words = [
    {
      id: 3,
      ligjerata: "001 Ligjërata 1",
      njesia: "Njësia 1",
      arabisht: "دَرْس",
      leximi: "Dars",
      shqip: "Mësim",
      kategoria: "Shkolla",
      imageUrl: "./illustrations/003.png",
      audioUrl: "./audio/003.mp3?v=4",
    },
    {
      id: 4,
      ligjerata: "001 Ligjërata 1",
      njesia: "Njësia 1",
      arabisht: "كِتَاب",
      leximi: "Kitāb",
      shqip: "Libër",
      kategoria: "Shkolla",
      imageUrl: null,
      audioUrl: "./audio/004.mp3?v=4",
    },
  ];

  return {
    theme: "dark",
    profile: { id: "demo-profile-1", display_name: "Nxënësi", accent_color: "#D0AD6B" },
    profilesCount: 1,
    progressVersion: 1,
    isDemo: true,
    fromFallback: false,
    pendingSyncCount: 0,
    activeTab: "home",
    inFocusMode: true,
    focusReturnTab: "home",
    studyMode: "cards",
    settingsOpen: false,
    filterSheetOpen: false,
    expandedUnits: new Set(),
    toolsSheet: { open: false, word: null, tab: "trace" },
    prefs: {
      tashkeel: "full",
      leximi: "always",
      direction: "ar-sq",
      autoAudio: false,
      dailyGoal: 15,
    },
    stats: {
      totalWords: words.length,
      cardsDue: 0,
      wordsLearned: 0,
      wordsMastered: 0,
      wordsPractised: 0,
      newWordsAvailable: words.length,
      starredCount: 0,
      hardCount: 0,
      studyStreak: 0,
      nextDue: null,
    },
    familyWeekly: { activeDays: 0, totalReviews: 0 },
    words,
    progressMap: new Map(),
    cognates: {},
    filters: { njesia: "", ligjerata: "", kategoria: "", smart: "" },
    filterOptions: { njesite: ["Njësia 1"], ligjeratat: ["001 Ligjërata 1"], kategorite: ["Shkolla"] },
    shuffle: false,
    session: {
      queue: [words[0]],
      initialTotal: 1,
      completedCount: 0,
      knownClicks: 0,
      repeatClicks: 0,
      difficultIds: new Set(),
      recalledWords: [],
      remainingNewCount: 1,
      totalMatching: 2,
      maxNewCards: 15,
      mode: "srs",
      finishedWithReviews: false,
      unlockedTodayLeaf: false,
    },
    recapExpanded: false,
    isFlipped: false,
    leximiRevealed: false,
    quiz: null,
    match: null,
    dictState: { query: "", filter: "all", category: "" },
    commute: null,
    canUndo: false,
    maxNewCards: 15,
    ...overrides,
  };
}

test("renderAuthScreen preserves draft.email & draft.classCode on error and sets inline .is-invalid + aria-invalid='true'", () => {
  const html = renderAuthScreen({
    theme: "dark",
    mode: "signup",
    error: "Kodi i klasës nuk është i saktë.",
    fieldError: "classCode",
    notice: "",
    busy: false,
    pendingEmail: "",
    draft: { email: "nxenesi@example.com", classCode: "GABIM-123" },
  });

  // Preserves both email and classCode values in the rendered inputs
  assert.ok(html.includes('id="auth-email"'), "missing email input");
  assert.ok(html.includes('value="nxenesi@example.com"'), "draft.email was not preserved");
  assert.ok(html.includes('id="auth-class-code"'), "missing classCode input");
  assert.ok(html.includes('value="GABIM-123"'), "draft.classCode was not preserved");

  // Inline error rendered on classCode with .is-invalid and aria-invalid="true"
  const classCodeInputMatch = html.match(/<input[^>]*id="auth-class-code"[^>]*>/);
  assert.ok(classCodeInputMatch, "could not find #auth-class-code input tag");
  assert.ok(classCodeInputMatch[0].includes("is-invalid"), "classCode input missing .is-invalid");
  assert.ok(classCodeInputMatch[0].includes('aria-invalid="true"'), 'classCode input missing aria-invalid="true"');
  assert.ok(classCodeInputMatch[0].includes('aria-describedby="auth-field-error"'), "classCode input missing aria-describedby");

  // Non-errored email input must NOT be marked invalid
  const emailInputMatch = html.match(/<input[^>]*id="auth-email"[^>]*>/);
  assert.ok(emailInputMatch, "could not find #auth-email input tag");
  assert.ok(!emailInputMatch[0].includes("is-invalid"), "non-errored email input should not have .is-invalid");
  assert.ok(!emailInputMatch[0].includes('aria-invalid="true"'), "non-errored email input should not have aria-invalid");

  // Inline error paragraph exists and top generic alert is not duplicated
  assert.ok(html.includes('id="auth-field-error"'), "missing inline #auth-field-error element");
  assert.ok(html.includes("Kodi i klasës nuk është i saktë."));
  assert.ok(!html.includes('class="alert alert--error"'), "should not duplicate top alert when fieldError is targeted");
});

test("renderMainApp flashcard sets inert on inactive face, omits role='button' on #flashcard-3d, and places .focus-audio-bar outside #card-scene", () => {
  // Unflipped state (front active, back inactive)
  const frontHtml = renderMainApp(makeBaseMainAppArgs({ isFlipped: false }));

  const flashcardOpenTag = frontHtml.match(/<div[^>]*id="flashcard-3d"[^>]*>/);
  assert.ok(flashcardOpenTag, "missing #flashcard-3d");
  assert.ok(
    !flashcardOpenTag[0].includes('role="button"'),
    "#flashcard-3d must NOT have role=\"button\" (prevents nested-interactive accessibility bug)"
  );

  const frontFaceTag = frontHtml.match(/<section[^>]*id="card-face-front"[^>]*>/);
  const backFaceTag = frontHtml.match(/<section[^>]*id="card-face-back"[^>]*>/);
  assert.ok(frontFaceTag && backFaceTag, "missing card face sections");
  assert.ok(!frontFaceTag[0].includes("inert"), "active front face must not be inert");
  assert.ok(frontFaceTag[0].includes('aria-hidden="false"'));
  assert.ok(backFaceTag[0].includes('inert aria-hidden="true"'), "inactive back face must have inert aria-hidden=\"true\"");

  // Flipped state (back active, front inactive)
  const backHtml = renderMainApp(makeBaseMainAppArgs({ isFlipped: true }));
  const flippedFrontTag = backHtml.match(/<section[^>]*id="card-face-front"[^>]*>/);
  const flippedBackTag = backHtml.match(/<section[^>]*id="card-face-back"[^>]*>/);
  assert.ok(flippedFrontTag[0].includes('inert aria-hidden="true"'), "inactive front face must have inert aria-hidden=\"true\"");
  assert.ok(!flippedBackTag[0].includes("inert"), "active back face must not be inert");
  assert.ok(flippedBackTag[0].includes('aria-hidden="false"'));

  // .focus-audio-bar must sit OUTSIDE #card-scene and offer both 1 and 0.75 playback rates
  const sceneStart = frontHtml.indexOf('id="card-scene"');
  const audioBarStart = frontHtml.indexOf('class="focus-audio-bar');
  const flashcardBackClose = frontHtml.indexOf("</section>", frontHtml.indexOf('id="card-face-back"'));
  assert.ok(sceneStart > 0 && audioBarStart > 0, "missing #card-scene or .focus-audio-bar");
  assert.ok(
    audioBarStart > flashcardBackClose,
    ".focus-audio-bar must appear after #card-scene / #flashcard-3d closes"
  );

  // Verify the slice between #card-scene start and .focus-audio-bar opening tag has balanced <div> tags (confirming #card-scene closed before .focus-audio-bar)
  const audioBarTagStart = frontHtml.lastIndexOf("<div", audioBarStart);
  const sceneSlice = frontHtml.slice(frontHtml.lastIndexOf("<div", sceneStart), audioBarTagStart);
  const openDivs = (sceneSlice.match(/<div\b/g) || []).length;
  const closeDivs = (sceneSlice.match(/<\/div>/g) || []).length;
  assert.equal(openDivs, closeDivs, "#card-scene <div> must be fully closed before .focus-audio-bar begins");

  const audioBarHtml = frontHtml.slice(audioBarStart, frontHtml.indexOf("</main>", audioBarStart));
  assert.ok(
    audioBarHtml.includes('data-action="play-audio"') && audioBarHtml.includes('data-rate="1"'),
    ".focus-audio-bar must include normal speed (data-rate=\"1\") button"
  );
  assert.ok(
    audioBarHtml.includes('data-rate="0.75"'),
    ".focus-audio-bar must include slow speed (data-rate=\"0.75\") button"
  );
});

test("renderMainApp shows 0% progress bar and honest empty-filter state (no dead restart-all) when totalMatching === 0", () => {
  const args = makeBaseMainAppArgs({
    filters: { njesia: "", ligjerata: "", kategoria: "", smart: "hard" },
    session: {
      queue: [],
      initialTotal: 0,
      completedCount: 0,
      knownClicks: 0,
      repeatClicks: 0,
      difficultIds: new Set(),
      recalledWords: [],
      remainingNewCount: 0,
      totalMatching: 0,
      maxNewCards: 15,
      mode: "srs",
      finishedWithReviews: false,
      unlockedTodayLeaf: false,
    },
  });

  const html = renderMainApp(args);

  assert.ok(html.includes('style="width:0%"'), "progress bar must be 0% when totalMatching === 0");
  assert.ok(!html.includes('style="width:100%"'), "must not render fake 100% progress bar on empty filter");
  assert.ok(html.includes("0 fjalë"), "counter must show 0 fjalë");
  assert.ok(html.includes("summary-card--empty-filter"), "must render honest empty-filter card");
  assert.ok(html.includes(SQ.emptyFilterTitle), "must show Albanian empty-filter heading");
  assert.ok(html.includes('data-action="reset-filters"'), "must offer clear-filter recovery action");
  assert.ok(!html.includes('data-action="restart-all"'), "must NOT render dead restart-all button when totalMatching === 0");
});

test("createDemoBackend saveCardReview increments study_days and restoreCardProgress decrements/deletes it back to 0", async () => {
  const prevStorage = globalThis.localStorage;
  const backing = new Map();
  globalThis.localStorage = {
    getItem(k) {
      return backing.has(k) ? backing.get(k) : null;
    },
    setItem(k, v) {
      backing.set(k, String(v));
    },
    removeItem(k) {
      backing.delete(k);
    },
    clear() {
      backing.clear();
    },
  };

  try {
    const backend = createDemoBackend();
    const profileId = "demo-profile-1";
    const today = new Date();
    const todayKey = formatLocalDateKey(today);

    // Baseline: 0 study days, 0 family weekly reviews
    const initialSummary = await backend.loadAllProfilesSummary();
    assert.equal(initialSummary.familyWeekly.totalReviews, 0);
    assert.equal(initialSummary.familyWeekly.activeDays, 0);

    // 1. Save a single card review today -> study_days increments to 1
    const r1 = reviewCard(null, "e_di", today);
    await backend.saveCardReview(profileId, 3, r1, todayKey);

    const afterReviewSummary = await backend.loadAllProfilesSummary();
    assert.equal(afterReviewSummary.familyWeekly.totalReviews, 1);
    assert.equal(afterReviewSummary.familyWeekly.activeDays, 1);
    const afterReviewProfile = await backend.loadProfileData(profileId);
    assert.deepEqual(afterReviewProfile.studyDateKeys, [todayKey]);
    assert.equal(afterReviewProfile.progressMap.get(3)?.repetitions, 1);

    // 2. Undo via restoreCardProgress(..., todayKey) -> study_days decrements/deletes back to 0!
    await backend.restoreCardProgress(profileId, 3, null, todayKey);

    const afterUndoSummary = await backend.loadAllProfilesSummary();
    assert.equal(afterUndoSummary.familyWeekly.totalReviews, 0, "Undo must decrement family weekly totalReviews back to 0");
    assert.equal(afterUndoSummary.familyWeekly.activeDays, 0, "Undo must remove empty study day from activeDays");
    const afterUndoProfile = await backend.loadProfileData(profileId);
    assert.deepEqual(afterUndoProfile.studyDateKeys, [], "Undo must remove todayKey from studyDateKeys");
    assert.equal(afterUndoProfile.progressMap.has(3), false, "Undo must delete previously-unseen card progress");

    // 3. Multi-review undo: 2 reviews today -> undo 1 leaves count at 1; undo 2nd removes day
    const r2 = reviewCard(null, "e_di", today);
    await backend.saveCardReview(profileId, 3, r1, todayKey);
    await backend.saveCardReview(profileId, 4, r2, todayKey);
    assert.equal((await backend.loadAllProfilesSummary()).familyWeekly.totalReviews, 2);

    await backend.restoreCardProgress(profileId, 4, null, todayKey);
    const afterFirstUndo = await backend.loadAllProfilesSummary();
    assert.equal(afterFirstUndo.familyWeekly.totalReviews, 1);
    assert.equal(afterFirstUndo.familyWeekly.activeDays, 1);

    await backend.restoreCardProgress(profileId, 3, null, todayKey);
    const afterSecondUndo = await backend.loadAllProfilesSummary();
    assert.equal(afterSecondUndo.familyWeekly.totalReviews, 0);
    assert.equal(afterSecondUndo.familyWeekly.activeDays, 0);
  } finally {
    if (prevStorage === undefined) {
      delete globalThis.localStorage;
    } else {
      globalThis.localStorage = prevStorage;
    }
  }
});

test("app/index.html, app/sw.js, and storage-client.js stay in sync on asset versions and every CORE_ASSET exists", () => {
  const html = fs.readFileSync(path.join(APP_DIR, "index.html"), "utf8");
  const sw = fs.readFileSync(path.join(APP_DIR, "sw.js"), "utf8");
  const storageSrc = fs.readFileSync(path.join(APP_DIR, "js", "storage-client.js"), "utf8");

  const swVerMatch = sw.match(/CACHE_NAME = "kursi-arabisht-v(\d+)"/);
  assert.ok(swVerMatch, "sw.js must define CACHE_NAME = kursi-arabisht-v<N>");
  const v = swVerMatch[1];

  const audioVerMatch = storageSrc.match(/AUDIO_ASSET_VERSION = "(\d+)"/);
  assert.ok(audioVerMatch, "storage-client.js must define AUDIO_ASSET_VERSION");
  const audioV = audioVerMatch[1];

  assert.ok(html.includes(`./styles.css?v=${v}"`), `index.html should reference styles.css?v=${v}`);
  assert.ok(html.includes(`./config.js?v=${v}"`), `index.html should reference config.js?v=${v}`);
  assert.ok(html.includes(`./js/main.js?v=${v}"`), `index.html should reference js/main.js?v=${v}`);

  assert.ok(sw.includes("cdn.jsdelivr.net") && sw.includes("/npm/@supabase/supabase-js"), "sw.js must cache Supabase UMD script");

  const coreBlockMatch = sw.match(/const CORE_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(coreBlockMatch, "missing CORE_ASSETS array in sw.js");
  const assets = [...coreBlockMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);

  const requiredAssets = [
    `./js/main.js?v=${v}`,
    "./js/components.js",
    "./js/srs.js",
    "./js/olive-tree.js",
    "./js/storage-client.js",
    "./js/audio-player.js",
    "./js/quiz-engine.js",
    "./js/format-arabic.js",
    "./js/sync-parser.js",
    "./js/i18n-sq.js",
    `./styles.css?v=${v}`,
    `./config.js?v=${v}`,
    "./illustrations/003.png",
    `./audio/003.mp3?v=${audioV}`,
  ];
  for (const req of requiredAssets) {
    assert.ok(assets.includes(req), `sw.js CORE_ASSETS missing ${req}`);
  }

  for (const asset of assets) {
    if (asset === "./") continue;
    const cleanRel = asset.replace(/^\.\//, "").split("?")[0];
    const absPath = path.join(APP_DIR, cleanRel);
    assert.ok(fs.existsSync(absPath), `Precached asset does not exist on disk: ${asset} (${absPath})`);
  }
});

