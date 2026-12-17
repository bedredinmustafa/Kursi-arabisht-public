import test from "node:test";
import assert from "node:assert/strict";
import { buildMatchRound, buildMultipleChoiceQuestion } from "../app/js/quiz-engine.js";

const sampleWords = [
  { id: 1, njesia: "Njësia 1", kategoria: "Pjesëz", arabisht: "نَعَمْ / لَا", shqip: "Po / Jo" },
  { id: 2, njesia: "Njësia 1", kategoria: "Libri", arabisht: "دَرْس", shqip: "Mësim" },
  { id: 3, njesia: "Njësia 1", kategoria: "Libri", arabisht: "حِوَار", shqip: "Dialog" },
  { id: 4, njesia: "Njësia 1", kategoria: "Libri", arabisht: "وَحْدَة", shqip: "Njësi mësimore" },
  { id: 5, njesia: "Njësia 2", kategoria: "Klasa", arabisht: "كِتَاب", shqip: "Libër" },
  { id: 6, njesia: "Njësia 2", kategoria: "Klasa", arabisht: "دَفْتَر", shqip: "Fletore" },
];

test("buildMultipleChoiceQuestion still returns 4 unique options even for 1-word categories", () => {
  const q = buildMultipleChoiceQuestion(sampleWords[0], sampleWords, () => 0.4);
  assert.equal(q.options.length, 4);
  assert.equal(q.options.filter((o) => o.isCorrect).length, 1);
  const uniqueIds = new Set(q.options.map((o) => o.wordId));
  assert.equal(uniqueIds.size, 4);
});

test("buildMatchRound returns matching left and right tile sets", () => {
  const round = buildMatchRound(sampleWords, 5, () => 0.3);
  assert.equal(round.words.length, 5);
  assert.equal(round.leftTiles.length, 5);
  assert.equal(round.rightTiles.length, 5);
  const leftIds = new Set(round.leftTiles.map((w) => w.id));
  const rightIds = new Set(round.rightTiles.map((w) => w.id));
  assert.deepEqual(leftIds, rightIds);
});
