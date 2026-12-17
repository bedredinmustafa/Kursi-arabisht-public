/**
 * Kursi Arabisht — Motori i Kuizeve (Zgjedhje e Shumëfishtë & Lidh Çiftet)
 * ---------------------------------------------------------------------------
 * Zgjedh opsione të zgjuara nga e njëjta kategori ose njësi, me fallback të sigurt
 * edhe për kategoritë me 1–3 fjalë.
 */

import { shuffleArray } from "./srs.js";

function lengthBucket(str) {
  const words = String(str ?? "").trim().split(/\s+/).filter(Boolean).length;
  return words <= 2 ? "word" : "phrase";
}

/**
 * Ndërton një pyetje me 4 opsione (1 e saktë + 3 distraktorë të zgjuar).
 */
export function buildMultipleChoiceQuestion(targetWord, allWords, rng = Math.random) {
  const pool = allWords.filter((w) => w.id !== targetWord.id && w.shqip !== targetWord.shqip);
  const targetBucket = lengthBucket(targetWord.shqip);

  const sameCatSameLen = pool.filter(
    (w) => w.kategoria === targetWord.kategoria && lengthBucket(w.shqip) === targetBucket
  );
  const sameCat = pool.filter((w) => w.kategoria === targetWord.kategoria);
  const sameUnitSameLen = pool.filter(
    (w) => w.njesia === targetWord.njesia && lengthBucket(w.shqip) === targetBucket
  );
  const sameUnit = pool.filter((w) => w.njesia === targetWord.njesia);
  const sameLen = pool.filter((w) => lengthBucket(w.shqip) === targetBucket);

  const tiers = [sameCatSameLen, sameCat, sameUnitSameLen, sameUnit, sameLen, pool];
  const picked = [];
  const usedIds = new Set([targetWord.id]);
  const usedLabels = new Set([targetWord.shqip.toLowerCase()]);

  for (const tier of tiers) {
    if (picked.length >= 3) break;
    for (const candidate of shuffleArray(tier, rng)) {
      if (picked.length >= 3) break;
      const lbl = candidate.shqip.toLowerCase();
      if (usedIds.has(candidate.id) || usedLabels.has(lbl)) continue;
      usedIds.add(candidate.id);
      usedLabels.add(lbl);
      picked.push(candidate);
    }
  }

  const options = shuffleArray([targetWord, ...picked], rng).map((w) => ({
    wordId: w.id,
    shqip: w.shqip,
    arabisht: w.arabisht,
    imageUrl: w.imageUrl || null,
    isCorrect: w.id === targetWord.id,
  }));

  return {
    target: targetWord,
    options,
  };
}

/**
 * Ndërton një raund të qetë "Lidh çiftet" me 5 çifte (ose më pak nëse filtri ka më pak fjalë).
 */
export function buildMatchRound(words, pairCount = 5, rng = Math.random) {
  const unique = [];
  const seenShqip = new Set();
  for (const w of shuffleArray(words, rng)) {
    const key = w.shqip.toLowerCase();
    if (seenShqip.has(key)) continue;
    seenShqip.add(key);
    unique.push(w);
    if (unique.length >= pairCount) break;
  }

  return {
    words: unique,
    leftTiles: shuffleArray(unique, rng),
    rightTiles: shuffleArray(unique, rng),
  };
}
