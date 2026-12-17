import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_DAILY_BUDGET,
  MASTERY_MIN_INTERVAL_DAYS,
  MASTERY_MIN_REPS,
  buildStudySession,
  computeCurriculumBreakdown,
  computeDueTimestamp,
  computeMasteryBreakdown,
  computeProfileStats,
  computeStudyStreak,
  formatIntervalSq,
  formatLocalDateKey,
  formatNextReviewSq,
  getDeckSnapshot,
  getNextScheduledDue,
  getWordMasteryTier,
  isWordHard,
  isWordMastered,
  requeueCardInSession,
  reviewCard,
} from "../app/js/srs.js";

function makeWord(id, overrides = {}) {
  return {
    id,
    ligjerata: "001 Ligjërata 1",
    njesia: "Njësia 1",
    arabisht: "كِتَاب",
    leximi: "Kitāb",
    shqip: `Fjala ${id}`,
    kategoria: "Libri",
    ...overrides,
  };
}

test("reviewCard lengthens interval progressively on consecutive 'E di' presses", () => {
  const now = new Date("2026-12-10T18:00:00Z");

  const r1 = reviewCard(null, "e_di", now);
  assert.equal(r1.repetitions, 1);
  assert.equal(r1.interval_days, 1);
  assert.equal(getWordMasteryTier(r1), "learning");
  assert.equal(isWordMastered(r1), false);

  const r2 = reviewCard(r1, "e_di", now);
  assert.equal(r2.repetitions, 2);
  assert.equal(r2.interval_days, 3);
  assert.equal(getWordMasteryTier(r2), "learning");
  assert.equal(isWordMastered(r2), false);

  const r3 = reviewCard(r2, "e_di", now);
  assert.equal(r3.repetitions, 3);
  assert.equal(r3.interval_days, 7);
  assert.equal(getWordMasteryTier(r3), "mastered");
  assert.equal(isWordMastered(r3), true);

  const r4 = reviewCard(r3, "e_di", now);
  assert.equal(r4.repetitions, 4);
  assert.ok(r4.interval_days > r3.interval_days, "4th interval should grow beyond 7 days");
  assert.equal(isWordMastered(r4), true);

  const r5 = reviewCard(r4, "e_di", now);
  assert.ok(r5.interval_days > r4.interval_days, "5th interval should grow further");
  assert.ok(r5.interval_days <= 180, "interval should stay bounded");
});

test("first-exposure 'Përsërit' does not penalize lapses or stability, while forgetting a reviewed word does", () => {
  const now = new Date("2026-12-10T18:00:00Z");

  // Unseen card marked "Përsërit" on very first encounter
  const first = reviewCard(null, "perserit", now);
  assert.equal(first.repetitions, 0);
  assert.equal(first.interval_days, 0);
  assert.equal(first.lapses, 0, "first-exposure Përsërit must keep lapses at 0");
  assert.equal(first.stability, 1.8, "first-exposure Përsërit must keep default stability 1.8");
  assert.equal(first.due_at, now.toISOString());
  assert.equal(first.last_reviewed_at, now.toISOString());
  assert.equal(getWordMasteryTier(first), "bud");
  assert.equal(isWordHard(first), false, "first-exposure Përsërit should not flag word as hard");

  // Unseen card that only has metadata (starred/note) still counts as first exposure
  const starredUnseen = reviewCard(
    { is_starred: true, personal_note: "shënim", last_reviewed_at: null },
    "perserit",
    now
  );
  assert.equal(starredUnseen.lapses, 0);
  assert.equal(starredUnseen.stability, 1.8);
  assert.equal(starredUnseen.is_starred, true);
  assert.equal(starredUnseen.personal_note, "shënim");

  // Forgetting a previously reviewed word increments lapses and lowers stability
  const learned = reviewCard(reviewCard(null, "e_di", now), "e_di", now);
  assert.equal(learned.interval_days, 3);
  assert.equal(learned.repetitions, 2);

  const forgotten = reviewCard(learned, "perserit", now);
  assert.equal(forgotten.repetitions, 0);
  assert.equal(forgotten.interval_days, 0);
  assert.equal(forgotten.lapses, 1);
  assert.ok(forgotten.stability < learned.stability, "stability should drop after forgetting");
  assert.equal(forgotten.due_at, now.toISOString());
  assert.equal(isWordHard(forgotten), true);

  // Forgetting a second time increments lapses to 2
  const forgottenAgain = reviewCard(forgotten, "perserit", now);
  assert.equal(forgottenAgain.lapses, 2);
  assert.ok(forgottenAgain.stability < forgotten.stability);
});

test("7-day mastery rule (reps >= 3 && interval_days >= 7) across tiers and breakdowns", () => {
  assert.equal(MASTERY_MIN_REPS, 3);
  assert.equal(MASTERY_MIN_INTERVAL_DAYS, 7);

  const ts = "2026-12-10T10:00:00Z";

  assert.equal(getWordMasteryTier(null), "unseen");
  assert.equal(getWordMasteryTier({ is_starred: true }), "unseen");
  assert.equal(getWordMasteryTier({ repetitions: 0, interval_days: 0, last_reviewed_at: ts }), "bud");
  assert.equal(getWordMasteryTier({ repetitions: 1, interval_days: 1, last_reviewed_at: ts }), "learning");
  assert.equal(getWordMasteryTier({ repetitions: 2, interval_days: 3, last_reviewed_at: ts }), "learning");
  assert.equal(getWordMasteryTier({ repetitions: 3, interval_days: 6, last_reviewed_at: ts }), "learning");
  assert.equal(getWordMasteryTier({ repetitions: 2, interval_days: 10, last_reviewed_at: ts }), "learning");
  assert.equal(getWordMasteryTier({ repetitions: 3, interval_days: 7, last_reviewed_at: ts }), "mastered");
  assert.equal(isWordMastered({ repetitions: 2, interval_days: 3, last_reviewed_at: ts }), false);
  assert.equal(isWordMastered({ repetitions: 3, interval_days: 7, last_reviewed_at: ts }), true);

  const words = [makeWord(1), makeWord(2), makeWord(3), makeWord(4), makeWord(5)];
  const progressMap = new Map([
    [1, { repetitions: 0, interval_days: 0, last_reviewed_at: ts }], // bud
    [2, { repetitions: 1, interval_days: 1, last_reviewed_at: ts }], // learning
    [3, { repetitions: 2, interval_days: 3, last_reviewed_at: ts }], // learning (NOT mastered under v4!)
    [4, { repetitions: 3, interval_days: 7, last_reviewed_at: ts }], // mastered
    // 5 is unseen
  ]);

  const breakdown = computeMasteryBreakdown(words, progressMap);
  assert.equal(breakdown.total, 5);
  assert.equal(breakdown.unseen, 1);
  assert.equal(breakdown.bud, 1);
  assert.equal(breakdown.learning, 2);
  assert.equal(breakdown.mastered, 1);
  assert.equal(breakdown.inLearningTotal, 3);
  assert.equal(breakdown.practised, 4);
  assert.equal(breakdown.learned, 3);
  assert.equal(breakdown.unseen + breakdown.inLearningTotal + breakdown.mastered, breakdown.total);
});

test("requeueCardInSession puts repeated card back later in the same session", () => {
  const q = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }];
  const next = requeueCardInSession(q, 0, 3);
  assert.deepEqual(
    next.map((c) => c.id),
    [2, 3, 4, 1, 5]
  );

  const shortQ = [{ id: 10 }, { id: 11 }];
  assert.deepEqual(
    requeueCardInSession(shortQ, 0, 3).map((c) => c.id),
    [11, 10]
  );

  const singleQ = [{ id: 99 }];
  assert.deepEqual(
    requeueCardInSession(singleQ, 0, 3).map((c) => c.id),
    [99]
  );
});

test("buildStudySession enforces combined dailyBudget (20) and prioritizes due reviews", () => {
  assert.equal(DEFAULT_DAILY_BUDGET, 20);
  const now = new Date("2026-12-10T12:00:00Z");
  const words = Array.from({ length: 35 }, (_, i) => makeWord(i + 1));

  // 12 due cards + 23 unseen cards -> dailyBudget 20 means 12 due + 8 new (not 12 + 15 = 27)
  const progressMap = new Map();
  for (let id = 1; id <= 12; id++) {
    progressMap.set(id, {
      repetitions: 1,
      interval_days: 1,
      due_at: new Date(now.getTime() - id * 3600_000).toISOString(),
      last_reviewed_at: "2026-12-08T12:00:00Z",
    });
  }

  const session = buildStudySession({
    words,
    progressMap,
    maxNewCards: 15,
    dailyBudget: 20,
    mode: "srs",
    now,
  });

  assert.equal(session.dueInSession, 12);
  assert.equal(session.newInSession, 8, "effectiveNewCap should be dailyBudget (20) - due (12) = 8");
  assert.equal(session.queue.length, 20);
  assert.equal(session.remainingNewCount, 15); // 23 unseen - 8 selected

  // When 20+ cards are due, 0 new cards are added
  for (let id = 13; id <= 22; id++) {
    progressMap.set(id, {
      repetitions: 1,
      interval_days: 1,
      due_at: new Date(now.getTime() - id * 3600_000).toISOString(),
      last_reviewed_at: "2026-12-08T12:00:00Z",
    });
  }
  const heavySession = buildStudySession({
    words,
    progressMap,
    maxNewCards: 15,
    dailyBudget: 20,
    mode: "srs",
    now,
  });
  assert.equal(heavySession.dueInSession, 22);
  assert.equal(heavySession.newInSession, 0);
  assert.equal(heavySession.queue.length, 22);
});

test("merciful backlog ordering sorts most-recently-due first when >10 due, oldest-due first when <=10", () => {
  const now = new Date("2026-12-10T12:00:00Z");

  // Small backlog (5 due <= 10): oldest due comes first
  const smallWords = Array.from({ length: 5 }, (_, i) => makeWord(i + 1));
  const smallProg = new Map([
    [1, { repetitions: 1, interval_days: 1, due_at: "2026-12-09T10:00:00Z", last_reviewed_at: "2026-12-08T10:00:00Z" }],
    [2, { repetitions: 1, interval_days: 1, due_at: "2026-12-05T10:00:00Z", last_reviewed_at: "2026-12-04T10:00:00Z" }], // oldest
    [3, { repetitions: 1, interval_days: 1, due_at: "2026-12-10T11:00:00Z", last_reviewed_at: "2026-12-09T11:00:00Z" }], // most recent
    [4, { repetitions: 1, interval_days: 1, due_at: "2026-12-07T10:00:00Z", last_reviewed_at: "2026-12-06T10:00:00Z" }],
    [5, { repetitions: 1, interval_days: 1, due_at: "2026-12-08T10:00:00Z", last_reviewed_at: "2026-12-07T10:00:00Z" }],
  ]);

  const smallSession = buildStudySession({ words: smallWords, progressMap: smallProg, mode: "srs", now });
  assert.deepEqual(
    smallSession.queue.map((w) => w.id),
    [2, 4, 5, 1, 3],
    "<=10 due should order oldest-due first"
  );

  // Large backlog (12 due > 10): most-recently-due comes first for quick wins
  const bigWords = Array.from({ length: 12 }, (_, i) => makeWord(i + 1));
  const bigProg = new Map();
  for (let id = 1; id <= 12; id++) {
    // Higher id = more recently due
    const dueMs = now.getTime() - (13 - id) * 86_400_000;
    bigProg.set(id, {
      repetitions: 1,
      interval_days: 1,
      due_at: new Date(dueMs).toISOString(),
      last_reviewed_at: "2026-11-20T10:00:00Z",
    });
  }

  const bigSession = buildStudySession({ words: bigWords, progressMap: bigProg, mode: "srs", now });
  assert.deepEqual(
    bigSession.queue.map((w) => w.id),
    [12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1],
    ">10 due should order most-recently-due first"
  );
});

test("getDeckSnapshot SSOT invariant matches buildStudySession({ mode: 'srs' }) across all deck sizes and filters", () => {
  const now = new Date("2026-12-10T12:00:00Z");

  const scenarios = [
    {
      name: "0 words",
      words: [],
      progressMap: new Map(),
      filters: {},
      expectedState: "no_matches",
      expectedCount: 0,
    },
    {
      name: "1 unseen word",
      words: [makeWord(1)],
      progressMap: new Map(),
      filters: {},
      expectedState: "ready_srs",
      expectedCount: 1,
    },
    {
      name: "1 caught-up word",
      words: [makeWord(1)],
      progressMap: new Map([
        [1, { repetitions: 1, interval_days: 3, due_at: "2026-12-13T04:00:00Z", last_reviewed_at: "2026-12-10T10:00:00Z" }],
      ]),
      filters: {},
      expectedState: "caught_up",
      expectedCount: 0,
    },
    {
      name: "15 unseen words",
      words: Array.from({ length: 15 }, (_, i) => makeWord(i + 1)),
      progressMap: new Map(),
      filters: {},
      expectedState: "ready_srs",
      expectedCount: 15,
    },
    {
      name: "24 unseen words (capped at maxNewCards=15)",
      words: Array.from({ length: 24 }, (_, i) => makeWord(i + 1)),
      progressMap: new Map(),
      filters: {},
      expectedState: "ready_srs",
      expectedCount: 15,
    },
    {
      name: "24 words with 8 due + 16 unseen (dailyBudget=20 -> 8 due + 12 new)",
      words: Array.from({ length: 24 }, (_, i) => makeWord(i + 1)),
      progressMap: new Map(
        Array.from({ length: 8 }, (_, i) => [
          i + 1,
          { repetitions: 1, interval_days: 1, due_at: "2026-12-09T04:00:00Z", last_reviewed_at: "2026-12-08T04:00:00Z" },
        ])
      ),
      filters: {},
      expectedState: "ready_srs",
      expectedCount: 20,
    },
    {
      name: "filtered empty smart=hard",
      words: Array.from({ length: 10 }, (_, i) => makeWord(i + 1)),
      progressMap: new Map(),
      filters: { smart: "hard" },
      expectedState: "no_matches",
      expectedCount: 0,
    },
    {
      name: "filtered lecture subset",
      words: [
        makeWord(1, { ligjerata: "001 Ligjërata 1" }),
        makeWord(2, { ligjerata: "002 Ligjërata 2" }),
        makeWord(3, { ligjerata: "002 Ligjërata 2" }),
      ],
      progressMap: new Map([
        [2, { repetitions: 0, interval_days: 0, lapses: 1, due_at: "2026-12-10T10:00:00Z", last_reviewed_at: "2026-12-10T10:00:00Z" }],
      ]),
      filters: { ligjerata: "002 Ligjërata 2" },
      expectedState: "ready_srs",
      expectedCount: 2,
    },
  ];

  for (const sc of scenarios) {
    const snap = getDeckSnapshot({
      words: sc.words,
      progressMap: sc.progressMap,
      filters: sc.filters,
      now,
    });
    const session = buildStudySession({
      words: sc.words,
      progressMap: sc.progressMap,
      filters: sc.filters,
      mode: "srs",
      now,
    });

    assert.equal(snap.state, sc.expectedState, `[${sc.name}] state mismatch`);
    assert.equal(snap.sessionCount, sc.expectedCount, `[${sc.name}] expected count mismatch`);
    assert.equal(
      snap.sessionCount,
      session.queue.length,
      `[${sc.name}] SSOT invariant broken: snapshot.sessionCount (${snap.sessionCount}) !== session.queue.length (${session.queue.length})`
    );
    assert.equal(snap.dueInSession, session.dueInSession, `[${sc.name}] dueInSession mismatch`);
    assert.equal(snap.newInSession, session.newInSession, `[${sc.name}] newInSession mismatch`);
  }
});

test("buildStudySession({ mode: 'due_only' }) includes only due cards and excludes unseen words", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const words = Array.from({ length: 10 }, (_, i) => makeWord(i + 1));
  const progressMap = new Map([
    [1, { repetitions: 1, interval_days: 1, due_at: "2026-12-09T04:00:00Z", last_reviewed_at: "2026-12-08T10:00:00Z" }], // due
    [2, { repetitions: 2, interval_days: 3, due_at: "2026-12-15T04:00:00Z", last_reviewed_at: "2026-12-10T10:00:00Z" }], // future
    [3, { repetitions: 0, interval_days: 0, due_at: "2026-12-10T11:00:00Z", last_reviewed_at: "2026-12-10T11:00:00Z" }], // due
  ]);

  const dueOnly = buildStudySession({
    words,
    progressMap,
    mode: "due_only",
    now,
  });

  assert.deepEqual(
    dueOnly.queue.map((w) => w.id),
    [1, 3]
  );
  assert.equal(dueOnly.dueInSession, 2);
  assert.equal(dueOnly.newInSession, 0);
  assert.equal(dueOnly.remainingNewCount, 0);
  assert.equal(dueOnly.totalMatching, 10);
});

test("getNextScheduledDue and formatNextReviewSq compute accurate Albanian schedules", () => {
  assert.equal(formatNextReviewSq(null), "");
  assert.equal(formatNextReviewSq(0), "Sot");
  assert.equal(formatNextReviewSq(1), "Nesër");
  assert.equal(formatNextReviewSq(3), "Pas 3 ditësh");
  assert.equal(formatNextReviewSq(30), "Pas 1 muaji");
  assert.equal(formatNextReviewSq(60), "Pas 2 muajsh");

  const now = new Date(2026, 11, 10, 12, 0, 0); // local Dec 10, 2026 12:00
  const words = [makeWord(1), makeWord(2), makeWord(3)];

  // No reviewed words yet -> null
  assert.equal(getNextScheduledDue(words, new Map(), now), null);

  // Due right now -> Sot
  const dueNowMap = new Map([
    [1, { repetitions: 0, interval_days: 0, due_at: now.toISOString(), last_reviewed_at: now.toISOString() }],
    [2, { repetitions: 1, interval_days: 3, due_at: computeDueTimestamp(now, 3), last_reviewed_at: now.toISOString() }],
  ]);
  const resNow = getNextScheduledDue(words, dueNowMap, now);
  assert.equal(resNow.daysUntil, 0);
  assert.equal(resNow.count, 1);
  assert.equal(resNow.label, "Sot");

  // Next due tomorrow -> Nesër (2 cards)
  const tomorrowMap = new Map([
    [1, { repetitions: 1, interval_days: 1, due_at: computeDueTimestamp(now, 1), last_reviewed_at: now.toISOString() }],
    [2, { repetitions: 1, interval_days: 1, due_at: computeDueTimestamp(now, 1), last_reviewed_at: now.toISOString() }],
    [3, { repetitions: 2, interval_days: 3, due_at: computeDueTimestamp(now, 3), last_reviewed_at: now.toISOString() }],
  ]);
  const resTomorrow = getNextScheduledDue(words, tomorrowMap, now);
  assert.equal(resTomorrow.daysUntil, 1);
  assert.equal(resTomorrow.count, 2);
  assert.equal(resTomorrow.label, "Nesër");

  // Earliest due in 3 days -> Pas 3 ditësh
  const in3DaysMap = new Map([
    [1, { repetitions: 2, interval_days: 3, due_at: computeDueTimestamp(now, 3), last_reviewed_at: now.toISOString() }],
    [2, { repetitions: 3, interval_days: 7, due_at: computeDueTimestamp(now, 7), last_reviewed_at: now.toISOString() }],
  ]);
  const res3Days = getNextScheduledDue(words, in3DaysMap, now);
  assert.equal(res3Days.daysUntil, 3);
  assert.equal(res3Days.count, 1);
  assert.equal(res3Days.label, "Pas 3 ditësh");

  // Earliest due in 30 days -> Pas 1 muaji
  const in1MonthMap = new Map([
    [1, { repetitions: 5, interval_days: 30, due_at: computeDueTimestamp(now, 30), last_reviewed_at: now.toISOString() }],
  ]);
  const resMonth = getNextScheduledDue(words, in1MonthMap, now);
  assert.equal(resMonth.daysUntil, 30);
  assert.equal(resMonth.count, 1);
  assert.equal(resMonth.label, "Pas 1 muaji");
});

test("computeStudyStreak counts consecutive days with invisible 1-grace-day per week", () => {
  const now = new Date(2026, 11, 10, 15, 0, 0); // Dec 10, 2026 local
  assert.equal(computeStudyStreak([], now), 0);
  assert.equal(computeStudyStreak(["2026-12-10", "2026-12-09", "2026-12-08"], now), 3);
  assert.equal(computeStudyStreak(["2026-12-09", "2026-12-08"], now), 2); // studied yesterday, active streak
  assert.equal(computeStudyStreak(["2026-12-08", "2026-12-07"], now), 0); // missed yesterday & today
  assert.equal(computeStudyStreak(["2026-12-10", "2026-12-08", "2026-12-07"], now), 3); // 1 grace day on Dec 9 bridges cleanly!
  assert.equal(computeStudyStreak(["2026-12-10", "2026-12-08", "2026-12-07"], now, { allowWeeklyGrace: false }), 1);
});

test("computeProfileStats reports due, learned, mastered, new, and streak accurately", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const words = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }];
  const progressMap = new Map([
    [1, { repetitions: 3, interval_days: 7, due_at: "2026-12-17T04:00:00Z", last_reviewed_at: "2026-12-10T10:00:00Z", is_starred: true }], // mastered
    [2, { repetitions: 2, interval_days: 3, due_at: "2026-12-13T04:00:00Z", last_reviewed_at: "2026-12-10T10:00:00Z" }], // learning
    [3, { repetitions: 1, interval_days: 1, due_at: "2026-12-09T04:00:00Z", last_reviewed_at: "2026-12-08T10:00:00Z" }], // learning + due
    [4, { repetitions: 0, interval_days: 0, due_at: "2026-12-10T10:00:00Z", last_reviewed_at: "2026-12-10T10:00:00Z", lapses: 2 }], // bud + due + hard
  ]);

  const stats = computeProfileStats({
    words,
    progressMap,
    studyDateKeys: [formatLocalDateKey(now)],
    now,
  });

  assert.equal(stats.totalWords, 5);
  assert.equal(stats.wordsMastered, 1);
  assert.equal(stats.wordsLearned, 3);
  assert.equal(stats.wordsPractised, 4);
  assert.equal(stats.cardsDue, 2);
  assert.equal(stats.newWordsAvailable, 1);
  assert.equal(stats.starredCount, 1);
  assert.equal(stats.hardCount, 1);
  assert.equal(stats.studyStreak, 1);
});

test("formatIntervalSq produces natural Albanian labels", () => {
  assert.equal(formatIntervalSq(0), "sot");
  assert.equal(formatIntervalSq(1), "pas 1 dite");
  assert.equal(formatIntervalSq(7), "pas 7 ditësh");
  assert.equal(formatIntervalSq(30), "pas 1 muaji");
  assert.equal(formatIntervalSq(60), "pas 2 muajsh");
});

test("computeCurriculumBreakdown groups units and lectures newest-first with v4 7-day mastery and dueCount", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const words = [
    { id: 1, njesia: "Njësia 1", ligjerata: "001 Ligjërata 1" },
    { id: 2, njesia: "Njësia 1", ligjerata: "001 Ligjërata 1" },
    { id: 3, njesia: "Njësia 1", ligjerata: "001 Ligjërata 1" },
    { id: 4, njesia: "Njësia 2", ligjerata: "002 Ligjërata 2" },
    { id: 5, njesia: "Njësia 2", ligjerata: "002 Ligjërata 2" },
  ];
  const progressMap = new Map([
    [1, { repetitions: 3, interval_days: 7, due_at: "2026-12-17T04:00:00Z", last_reviewed_at: "2026-12-10T10:00:00Z" }], // mastered, not due
    [2, { repetitions: 2, interval_days: 3, due_at: "2026-12-09T04:00:00Z", last_reviewed_at: "2026-12-06T10:00:00Z" }], // learning, due
    // 3 unseen
    [4, { repetitions: 0, interval_days: 0, due_at: "2026-12-10T11:00:00Z", last_reviewed_at: "2026-12-10T11:00:00Z" }], // bud, due
    [5, { repetitions: 1, interval_days: 1, due_at: "2026-12-09T04:00:00Z", last_reviewed_at: "2026-12-08T10:00:00Z" }], // learning, due
  ]);

  const { units, lecturesDesc } = computeCurriculumBreakdown(words, progressMap, now);
  assert.equal(units.length, 2);
  assert.equal(units[0].njesia, "Njësia 2");
  assert.equal(units[0].dueCount, 2);
  assert.equal(units[1].njesia, "Njësia 1");
  assert.equal(units[1].dueCount, 1);

  assert.equal(lecturesDesc[0].ligjerata, "002 Ligjërata 2");
  assert.equal(lecturesDesc[0].isLatest, true);
  assert.equal(lecturesDesc[0].mastered, 0);
  assert.equal(lecturesDesc[0].learning, 2); // bud (1) + recalledLearning (1)
  assert.equal(lecturesDesc[0].bud, 1);
  assert.equal(lecturesDesc[0].dueCount, 2);

  assert.equal(lecturesDesc[1].ligjerata, "001 Ligjërata 1");
  assert.equal(lecturesDesc[1].mastered, 1);
  assert.equal(lecturesDesc[1].learning, 1); // reps:2/int:3 is learning, NOT mastered
  assert.equal(lecturesDesc[1].unseen, 1);
  assert.equal(lecturesDesc[1].dueCount, 1);
});
