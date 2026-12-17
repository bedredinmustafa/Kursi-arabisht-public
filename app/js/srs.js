/**
 * Kursi Arabisht — Motori origjinal i përsëritjes me hapësira kohore (SRS)
 * ---------------------------------------------------------------------------
 * Kod tërësisht origjinal për intervalet e përsëritjes, rikthimin brenda sesionit,
 * serinë me 1 ditë pushimi të qetë në javë, dhe statistikat e unifikuara të ligjëratave.
 */

const MIN_STABILITY = 1.3;
const MAX_STABILITY = 2.6;
const DEFAULT_STABILITY = 1.8;
const MAX_INTERVAL_DAYS = 180;
const INITIAL_LADDER = [1, 3, 7];

export const DEFAULT_DAILY_BUDGET = 20;
export const MASTERY_MIN_REPS = 3;
export const MASTERY_MIN_INTERVAL_DAYS = 7;

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function round2(val) {
  return Math.round(val * 100) / 100;
}

export function formatLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computeDueTimestamp(now, intervalDays) {
  if (intervalDays <= 0) {
    return now.toISOString();
  }
  const target = new Date(now.getFullYear(), now.getMonth(), now.getDate() + intervalDays, 4, 0, 0, 0);
  return target.toISOString();
}

/**
 * Burim i vetëm i së vërtetës për gjendjen e përvetësimit të një fjale:
 * - "unseen"   : fjalë ende e papraktikuar (!last_reviewed_at)
 * - "bud"      : fjalë e parë / shënuar Përsërit (last_reviewed_at, repetitions === 0)
 * - "learning" : fjalë e kujtuar, në konsolidim (repetitions >= 1, ende < 7 ditë / 3 kujtime)
 * - "mastered" : fjalë e zotëruar vërtet (repetitions >= 3 && interval_days >= 7)
 */
export function getWordMasteryTier(prog) {
  if (!prog || !prog.last_reviewed_at) return "unseen";
  const reps = Math.max(0, Number(prog.repetitions ?? 0));
  const interval = Math.max(0, Number(prog.interval_days ?? 0));
  if (reps >= MASTERY_MIN_REPS && interval >= MASTERY_MIN_INTERVAL_DAYS) {
    return "mastered";
  }
  if (reps >= 1) return "learning";
  return "bud";
}

export function isWordMastered(prog) {
  return getWordMasteryTier(prog) === "mastered";
}

export function isWordLearned(prog) {
  const tier = getWordMasteryTier(prog);
  return tier === "learning" || tier === "mastered";
}

export function isWordDue(prog, nowMs = Date.now()) {
  if (!prog || !prog.last_reviewed_at) return false;
  const dueMs = prog.due_at ? new Date(prog.due_at).getTime() : 0;
  return prog.interval_days === 0 || dueMs <= nowMs;
}

export function isWordHard(prog) {
  if (!prog) return false;
  const lapses = Number(prog.lapses ?? 0);
  const reps = Number(prog.repetitions ?? 0);
  return lapses >= 2 || (lapses >= 1 && reps === 0);
}

export function reviewCard(previous, rating, now = new Date()) {
  const isFirstExposure = !previous?.last_reviewed_at;
  const prevReps = Math.max(0, Number(previous?.repetitions ?? 0));
  const prevInterval = Math.max(0, Number(previous?.interval_days ?? 0));
  const prevStability = clamp(
    Number(previous?.stability ?? DEFAULT_STABILITY),
    MIN_STABILITY,
    MAX_STABILITY
  );
  const prevLapses = Math.max(0, Number(previous?.lapses ?? 0));
  const nowIso = now.toISOString();

  const preservedMeta = {
    is_starred: Boolean(previous?.is_starred),
    personal_note: previous?.personal_note ?? null,
  };

  if (rating === "perserit") {
    // Mos ndëshko një fjalë krejt të re si "gabim/lapse" në takimin e parë me të
    const nextLapses = isFirstExposure ? prevLapses : prevLapses + 1;
    const nextStability = isFirstExposure
      ? prevStability
      : round2(clamp(prevStability - 0.15, MIN_STABILITY, MAX_STABILITY));
    return {
      ...preservedMeta,
      repetitions: 0,
      interval_days: 0,
      stability: nextStability,
      lapses: nextLapses,
      due_at: nowIso,
      last_reviewed_at: nowIso,
      updated_at: nowIso,
    };
  }

  if (rating !== "e_di") {
    throw new Error(`Vlerësim i panjohur i kartelës: ${rating}`);
  }

  let nextInterval;
  if (prevReps < INITIAL_LADDER.length) {
    nextInterval = INITIAL_LADDER[prevReps];
  } else {
    const scaled = Math.round(prevInterval * prevStability);
    nextInterval = clamp(Math.max(prevInterval + 1, scaled), 1, MAX_INTERVAL_DAYS);
  }

  const nextStability = round2(clamp(prevStability + 0.08, MIN_STABILITY, MAX_STABILITY));

  return {
    ...preservedMeta,
    repetitions: prevReps + 1,
    interval_days: nextInterval,
    stability: nextStability,
    lapses: prevLapses,
    due_at: computeDueTimestamp(now, nextInterval),
    last_reviewed_at: nowIso,
    updated_at: nowIso,
  };
}

export function requeueCardInSession(queue, currentIndex, offset = 3) {
  if (!Array.isArray(queue) || queue.length === 0) return [];
  if (currentIndex < 0 || currentIndex >= queue.length) return [...queue];

  const card = queue[currentIndex];
  const remaining = queue.slice(currentIndex + 1);

  if (remaining.length === 0) {
    return [card];
  }

  const insertAt = Math.min(offset, remaining.length);
  const nextQueue = [...remaining];
  nextQueue.splice(insertAt, 0, card);
  return nextQueue;
}

export function shuffleArray(items, rng = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Filtron fjalët sipas Njësisë, Ligjëratës, Kategorisë, Të ruajturave (★) dhe Fjalëve të vështira.
 */
export function filterWords(words, filters = {}, progressMap = null) {
  const { njesia = "", ligjerata = "", kategoria = "", smart = "" } = filters;
  return words.filter((w) => {
    if (njesia && w.njesia !== njesia) return false;
    if (ligjerata && w.ligjerata !== ligjerata) return false;
    if (kategoria && w.kategoria !== kategoria) return false;

    if (smart === "starred" && progressMap) {
      if (!progressMap.get(w.id)?.is_starred) return false;
    } else if (smart === "hard" && progressMap) {
      if (!isWordHard(progressMap.get(w.id))) return false;
    }

    return true;
  });
}

/**
 * Llogarit datën e saktë të përsëritjes së radhës (p.sh. "Sot", "Nesër", "Pas 3 ditësh")
 * dhe numrin e kartelave të planifikuara për atë ditë, pa e fiksuar kurrë "Nesër".
 */
export function getNextScheduledDue(words, progressMap, now = new Date()) {
  if (!words || words.length === 0 || !progressMap) return null;

  const nowMs = now.getTime();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  let dueNowCount = 0;
  let earliestFutureDayMs = Infinity;
  let earliestFutureDueAt = null;
  const futureCountsByDay = new Map();

  for (const w of words) {
    const prog = progressMap.get(w.id);
    if (!prog || !prog.last_reviewed_at) continue;

    const dueMs = prog.due_at ? new Date(prog.due_at).getTime() : 0;
    if (prog.interval_days === 0 || dueMs <= nowMs) {
      dueNowCount++;
      continue;
    }

    const d = new Date(dueMs);
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    futureCountsByDay.set(dayStart, (futureCountsByDay.get(dayStart) || 0) + 1);
    if (dayStart < earliestFutureDayMs) {
      earliestFutureDayMs = dayStart;
      earliestFutureDueAt = prog.due_at;
    }
  }

  if (dueNowCount > 0) {
    return {
      dueAt: now.toISOString(),
      daysUntil: 0,
      count: dueNowCount,
      label: formatNextReviewSq(0),
    };
  }

  if (!Number.isFinite(earliestFutureDayMs)) {
    return null;
  }

  const daysUntil = Math.max(1, Math.round((earliestFutureDayMs - startOfToday) / 86_400_000));
  return {
    dueAt: earliestFutureDueAt,
    daysUntil,
    count: futureCountsByDay.get(earliestFutureDayMs) || 1,
    label: formatNextReviewSq(daysUntil),
  };
}

function partitionAndOrderSrs({
  matching,
  progressMap,
  shuffle = false,
  maxNewCards = 15,
  maxDueCards = 25,
  dailyBudget = DEFAULT_DAILY_BUDGET,
  now = new Date(),
  rng = Math.random,
}) {
  const nowMs = now.getTime();
  const dueEntries = [];
  const newCards = [];

  for (const word of matching) {
    const prog = progressMap.get(word.id);
    if (!prog || !prog.last_reviewed_at) {
      newCards.push(word);
    } else {
      const dueMs = prog.due_at ? new Date(prog.due_at).getTime() : 0;
      if (prog.interval_days === 0 || dueMs <= nowMs) {
        dueEntries.push({ word, dueMs });
      }
    }
  }

  // Kur ka prapambetje të madhe (>10 kartela), fillo nga ato të skaduara më së fundmi (fitore të shpejta)
  if (dueEntries.length > 10) {
    dueEntries.sort((a, b) => b.dueMs - a.dueMs || a.word.id - b.word.id);
  } else {
    dueEntries.sort((a, b) => a.dueMs - b.dueMs || a.word.id - b.word.id);
  }

  const cappedDue = dueEntries.slice(0, Math.max(1, maxDueCards)).map((entry) => entry.word);
  // Buxheti i kombinuar ditor: mos shto 15 fjalë të reja mbi një prapambetje të madhe përsëritjesh
  const effectiveNewCap = Math.max(
    0,
    Math.min(maxNewCards, Math.max(0, dailyBudget - cappedDue.length))
  );

  const orderedNew = shuffle ? shuffleArray(newCards, rng) : [...newCards].sort((a, b) => a.id - b.id);
  const selectedNew = orderedNew.slice(0, effectiveNewCap);
  const remainingNewCount = Math.max(0, orderedNew.length - selectedNew.length);

  return {
    dueTotal: dueEntries.length,
    newTotal: newCards.length,
    orderedDue: cappedDue,
    selectedNew,
    remainingNewCount,
  };
}

/**
 * Burim i vetëm i së vërtetës për butonat "Fillo" (Kryefaqja, Ligjërata e javës, Progresi)
 * dhe për gjendjen boshe — garanton që numri në buton = gjatësia e saktë e sesionit.
 */
export function getDeckSnapshot({
  words,
  progressMap,
  filters = {},
  maxNewCards = 15,
  maxDueCards = 25,
  dailyBudget = DEFAULT_DAILY_BUDGET,
  now = new Date(),
}) {
  const matching = filterWords(words, filters, progressMap);
  const part = partitionAndOrderSrs({
    matching,
    progressMap,
    shuffle: false,
    maxNewCards,
    maxDueCards,
    dailyBudget,
    now,
  });

  const dueInSession = part.orderedDue.length;
  const newInSession = part.selectedNew.length;
  const sessionCount = dueInSession + newInSession;
  const nextDue = getNextScheduledDue(matching, progressMap, now);

  let state = "ready_srs";
  if (matching.length === 0) {
    state = "no_matches";
  } else if (sessionCount === 0) {
    state = "caught_up";
  }

  return {
    matchingCount: matching.length,
    dueTotal: part.dueTotal,
    newTotal: part.newTotal,
    dueInSession,
    newInSession,
    sessionCount,
    remainingNewAfterSession: part.remainingNewCount,
    isCapped: part.dueTotal + part.newTotal > sessionCount,
    nextDue,
    state,
  };
}

/**
 * Ndërton radhën e sesionit të studimit:
 * - "srs": kartelat e skaduara + fjalë të reja brenda buxhetit ditor të kombinuar.
 * - "due_only": vetëm kartelat e skaduara për përsëritje në filtrin aktiv.
 * - "practice_all": ushtrim i lirë (nuk ndryshon orarin SRS) mbi të gjitha fjalët e filtrit.
 * - "difficult": vetëm fjalët që u shënuan "Përsërit" gjatë sesionit të kaluar.
 */
export function buildStudySession({
  words,
  progressMap,
  filters = {},
  shuffle = false,
  maxNewCards = 15,
  maxDueCards = 25,
  dailyBudget = DEFAULT_DAILY_BUDGET,
  mode = "srs",
  difficultIds = [],
  now = new Date(),
  rng = Math.random,
}) {
  const matching = filterWords(words, filters, progressMap);

  if (mode === "difficult") {
    const diffSet = new Set(difficultIds);
    const list = matching.filter((w) => diffSet.has(w.id));
    return {
      queue: shuffle ? shuffleArray(list, rng) : list,
      dueInSession: list.length,
      newInSession: 0,
      remainingNewCount: 0,
      totalMatching: matching.length,
    };
  }

  if (mode === "practice_all") {
    return {
      queue: shuffle ? shuffleArray(matching, rng) : [...matching],
      dueInSession: matching.length,
      newInSession: 0,
      remainingNewCount: 0,
      totalMatching: matching.length,
    };
  }

  const part = partitionAndOrderSrs({
    matching,
    progressMap,
    shuffle,
    maxNewCards: mode === "due_only" ? 0 : maxNewCards,
    maxDueCards,
    dailyBudget,
    now,
    rng,
  });

  const selectedNew = mode === "due_only" ? [] : part.selectedNew;
  const combined = shuffle
    ? shuffleArray([...part.orderedDue, ...selectedNew], rng)
    : [...part.orderedDue, ...selectedNew];

  return {
    queue: combined,
    dueInSession: part.orderedDue.length,
    newInSession: selectedNew.length,
    remainingNewCount: mode === "due_only" ? 0 : part.remainingNewCount,
    totalMatching: matching.length,
  };
}

/**
 * Llogarit serinë aktuale të ditëve të studimit (me 1 ditë pushimi të qetë në 7 ditë,
 * në mënyrë që një mbrëmje e zënë të mos prishë motivimin).
 */
export function computeStudyStreak(studyDateKeys, now = new Date(), { allowWeeklyGrace = true } = {}) {
  if (!studyDateKeys || studyDateKeys.length === 0) return 0;

  const dateSet = new Set(studyDateKeys);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayKey = formatLocalDateKey(today);

  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const yesterdayKey = formatLocalDateKey(yesterday);

  let cursor;
  if (dateSet.has(todayKey)) {
    cursor = today;
  } else if (dateSet.has(yesterdayKey)) {
    cursor = yesterday;
  } else {
    return 0;
  }

  let streak = 0;
  let daysSinceLastGrace = 7;

  while (true) {
    const key = formatLocalDateKey(cursor);
    if (dateSet.has(key)) {
      streak++;
      daysSinceLastGrace++;
      cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
      continue;
    }

    if (allowWeeklyGrace && daysSinceLastGrace >= 7) {
      const prevDay = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() - 1);
      if (dateSet.has(formatLocalDateKey(prevDay))) {
        daysSinceLastGrace = 0;
        cursor = prevDay;
        continue;
      }
    }

    break;
  }

  return streak;
}

export function computeProfileStats({ words, progressMap, studyDateKeys, now = new Date() }) {
  const nowMs = now.getTime();
  let cardsDue = 0;
  let wordsLearned = 0;
  let wordsMastered = 0;
  let wordsPractised = 0;
  let newWordsAvailable = 0;
  let starredCount = 0;
  let hardCount = 0;

  for (const w of words) {
    const prog = progressMap.get(w.id);
    if (!prog) {
      newWordsAvailable++;
      continue;
    }
    if (prog.is_starred) starredCount++;
    if (isWordHard(prog)) hardCount++;

    const tier = getWordMasteryTier(prog);
    if (tier === "unseen") {
      newWordsAvailable++;
      continue;
    }
    wordsPractised++;
    if (tier === "learning" || tier === "mastered") {
      wordsLearned++;
    }
    if (tier === "mastered") {
      wordsMastered++;
    }
    if (isWordDue(prog, nowMs)) {
      cardsDue++;
    }
  }

  const studyStreak = computeStudyStreak(studyDateKeys, now);
  const nextDue = getNextScheduledDue(words, progressMap, now);

  return {
    totalWords: words.length,
    cardsDue,
    wordsLearned,
    wordsMastered,
    wordsPractised,
    newWordsAvailable,
    starredCount,
    hardCount,
    studyStreak,
    nextDue,
  };
}

/**
 * Zbulon ligjëratën më të re në fjalor (p.sh. "019 Ligjërata 19") për kartën "Këtë javë në klasë".
 */
export function getLatestLectureStats(words, progressMap, now = new Date(), maxNewCards = 15) {
  if (!words || words.length === 0) return null;

  let bestNum = -1;
  let latestLecture = "";

  for (const w of words) {
    if (!w.ligjerata) continue;
    const match = w.ligjerata.match(/(\d+)/);
    const num = match ? Number(match[1]) : 0;
    if (num >= bestNum) {
      bestNum = num;
      latestLecture = w.ligjerata;
    }
  }

  if (!latestLecture) return null;

  const lectureWords = words.filter((w) => w.ligjerata === latestLecture);
  let learned = 0;
  let unseen = 0;
  let dueCount = 0;
  const nowMs = now.getTime();
  for (const w of lectureWords) {
    const p = progressMap.get(w.id);
    if (isWordLearned(p)) learned++;
    if (!p || !p.last_reviewed_at) unseen++;
    if (isWordDue(p, nowMs)) dueCount++;
  }

  const snapshot = getDeckSnapshot({
    words: lectureWords,
    progressMap,
    maxNewCards,
    now,
  });

  return {
    ligjerata: latestLecture,
    njesia: lectureWords[0]?.njesia || "",
    total: lectureWords.length,
    learned,
    unseen,
    dueCount,
    sessionCount: snapshot.sessionCount,
    snapshot,
    percent: lectureWords.length > 0 ? Math.round((learned / lectureWords.length) * 100) : 0,
  };
}

/**
 * Llogarit gjendjet e përvetësimit për një grup fjalësh (100% konsistente në Fjalor, Progres, Pemë).
 * - unseen   : Të reja (ende pa vlerësim)
 * - bud      : Të nisura (Përsërit, repetitions === 0)
 * - learning : Në mësim (repetitions >= 1, ende < 7 ditë / 3 kujtime)
 * - mastered : Të zotëruara (repetitions >= 3 && interval_days >= 7)
 * - inLearningTotal = bud + learning (kështu unseen + inLearningTotal + mastered === total)
 */
export function computeMasteryBreakdown(words, progressMap) {
  let unseen = 0;
  let bud = 0;
  let learning = 0;
  let mastered = 0;

  for (const w of words) {
    const tier = getWordMasteryTier(progressMap.get(w.id));
    if (tier === "unseen") unseen++;
    else if (tier === "bud") bud++;
    else if (tier === "learning") learning++;
    else mastered++;
  }

  return {
    total: words.length,
    unseen,
    bud,
    learning,
    mastered,
    inLearningTotal: bud + learning,
    practised: bud + learning + mastered,
    learned: learning + mastered,
  };
}

/**
 * Grupon fjalorin sipas Njësisë -> Ligjëratës me progresin e unifikuar + numrin e fjalëve për përsëritje,
 * të renditura nga më e reja te më e vjetra (për filtrin vizual, Progresin dhe Pema ime).
 */
export function computeCurriculumBreakdown(words, progressMap, now = new Date()) {
  if (!words || words.length === 0) {
    return { units: [], lecturesDesc: [] };
  }

  const nowMs = now.getTime();
  const latest = getLatestLectureStats(words, progressMap, now);
  const latestKey = latest?.ligjerata || "";

  const lectureMap = new Map();
  for (const w of words) {
    const lec = w.ligjerata || "";
    const unit = w.njesia || "";
    if (!lec) continue;
    if (!lectureMap.has(lec)) {
      lectureMap.set(lec, { ligjerata: lec, njesia: unit, words: [] });
    }
    lectureMap.get(lec).words.push(w);
  }

  const parseNum = (str) => {
    const m = String(str || "").match(/(\d+)/);
    return m ? Number(m[1]) : 0;
  };

  const lecturesDesc = [...lectureMap.values()]
    .map((entry) => {
      const m = computeMasteryBreakdown(entry.words, progressMap);
      let dueCount = 0;
      for (const w of entry.words) {
        if (isWordDue(progressMap.get(w.id), nowMs)) dueCount++;
      }
      const snapshot = getDeckSnapshot({
        words: entry.words,
        progressMap,
        now,
      });
      return {
        ligjerata: entry.ligjerata,
        njesia: entry.njesia,
        total: m.total,
        mastered: m.mastered,
        learning: m.inLearningTotal,
        recalledLearning: m.learning,
        bud: m.bud,
        unseen: m.unseen,
        practised: m.practised,
        learned: m.learned,
        dueCount,
        sessionCount: snapshot.sessionCount,
        nextDue: snapshot.nextDue,
        percent: m.total > 0 ? Math.round((m.learned / m.total) * 100) : 0,
        isLatest: entry.ligjerata === latestKey,
        orderNum: parseNum(entry.ligjerata),
      };
    })
    .sort((a, b) => b.orderNum - a.orderNum || b.ligjerata.localeCompare(a.ligjerata));

  const unitMap = new Map();
  for (const lec of lecturesDesc) {
    const uKey = lec.njesia || "Të tjera";
    if (!unitMap.has(uKey)) {
      unitMap.set(uKey, {
        njesia: uKey,
        orderNum: parseNum(uKey),
        total: 0,
        learned: 0,
        practised: 0,
        mastered: 0,
        learning: 0,
        bud: 0,
        unseen: 0,
        dueCount: 0,
        lectures: [],
      });
    }
    const u = unitMap.get(uKey);
    u.total += lec.total;
    u.learned += lec.learned;
    u.practised += lec.practised;
    u.mastered += lec.mastered;
    u.learning += lec.learning;
    u.bud += lec.bud;
    u.unseen += lec.unseen;
    u.dueCount += lec.dueCount;
    u.lectures.push(lec);
  }

  const units = [...unitMap.values()].sort(
    (a, b) => b.orderNum - a.orderNum || b.njesia.localeCompare(a.njesia)
  );

  return { units, lecturesDesc };
}

export function formatIntervalSq(days) {
  if (days <= 0) return "sot";
  if (days === 1) return "pas 1 dite";
  if (days < 30) return `pas ${days} ditësh`;
  const months = Math.round(days / 30);
  return months === 1 ? "pas 1 muaji" : `pas ${months} muajsh`;
}

export function formatNextReviewSq(daysUntil) {
  if (daysUntil == null) return "";
  if (daysUntil <= 0) return "Sot";
  if (daysUntil === 1) return "Nesër";
  if (daysUntil < 30) return `Pas ${daysUntil} ditësh`;
  const months = Math.round(daysUntil / 30);
  return months === 1 ? "Pas 1 muaji" : `Pas ${months} muajsh`;
}

/**
 * Gjen fjalën e fundit të studiuar sot (për kartën "Përsëritja e radhës" në pamjen e kompjuterit).
 */
export function getLastStudiedTodayWord(words, progressMap, now = new Date()) {
  if (!words || !progressMap) return null;
  const todayKey = formatLocalDateKey(now);
  let bestWord = null;
  let bestTs = -1;

  for (const w of words) {
    const p = progressMap.get(w.id);
    if (!p?.last_reviewed_at) continue;
    const d = new Date(p.last_reviewed_at);
    if (Number.isNaN(d.getTime())) continue;
    if (formatLocalDateKey(d) !== todayKey) continue;
    if (d.getTime() > bestTs) {
      bestTs = d.getTime();
      bestWord = w;
    }
  }

  return bestWord;
}
