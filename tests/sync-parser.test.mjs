import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  formatIllustrationName,
  formatLectureBadge,
  parseFjaloriCsv,
  parseIllustrationFilename,
} from "../app/js/sync-parser.js";

test("parseFjaloriCsv parses valid Albanian & Arabic CSV with quoted commas", () => {
  const csv = [
    "ID,Ligjërata,Njësia,Arabisht,Leximi,Shqip,Kategoria",
    '1,"001 Ligjërata 1","Njësia 1: التحية والتعارف","فهرس الكتاب","Fihris al-kitāb","Përmbajtja e librit, indeksi","Libri"',
    '2,"001 Ligjërata 1","Njësia 1: التحية والتعارف","وحدة","Wahdah","Njësi mësimore","Libri"',
  ].join("\n");

  const words = parseFjaloriCsv(csv);
  assert.equal(words.length, 2);
  assert.equal(words[0].id, 1);
  assert.equal(words[0].shqip, "Përmbajtja e librit, indeksi");
  assert.equal(words[1].arabisht, "وحدة");
});

test("parseFjaloriCsv rejects broken HTML responses and missing columns so fallback stays intact", () => {
  assert.throws(() => parseFjaloriCsv("<!DOCTYPE html><html>Error</html>"));
  assert.throws(() => parseFjaloriCsv("ID,Arabisht\n1,كتاب"));
  assert.throws(() => parseFjaloriCsv("ID,Ligjërata,Njësia,Arabisht,Leximi,Shqip,Kategoria\n"));
});

test("parseFjaloriCsv rejects duplicate permanent IDs", () => {
  const csv = [
    "ID,Ligjërata,Njësia,Arabisht,Leximi,Shqip,Kategoria",
    "1,001 Ligjërata 1,Njësia 1,كتاب,Kitāb,Libër,Libri",
    "1,001 Ligjërata 1,Njësia 1,درس,Dars,Mësim,Libri",
  ].join("\n");
  assert.throws(() => parseFjaloriCsv(csv), /dyfishtë/);
});

test("parseIllustrationFilename maps 001.png and 1024.png to permanent integer IDs", () => {
  assert.deepEqual(parseIllustrationFilename("001.png"), { wordId: 1, storageName: "001.png" });
  assert.deepEqual(parseIllustrationFilename("236.PNG"), { wordId: 236, storageName: "236.png" });
  assert.deepEqual(parseIllustrationFilename("1024.png"), { wordId: 1024, storageName: "1024.png" });
  assert.equal(parseIllustrationFilename("notes.pdf"), null);
  assert.equal(parseIllustrationFilename("000.png"), null);
  assert.equal(formatIllustrationName(7), "007.png");
});

test("formatLectureBadge strips numeric sorting prefix cleanly", () => {
  assert.equal(formatLectureBadge("001 Ligjërata 1"), "Ligjërata 1");
  assert.equal(formatLectureBadge("017 Ligjërata 17"), "Ligjërata 17");
  assert.equal(formatLectureBadge("Ligjërata 2"), "Ligjërata 2");
});

test("fallback-words.json contains all 236 real vocalized words with unique IDs", () => {
  const raw = readFileSync(new URL("../app/data/fallback-words.json", import.meta.url), "utf8");
  const words = JSON.parse(raw);
  assert.equal(words.length, 236);
  const ids = new Set(words.map((w) => w.id));
  assert.equal(ids.size, 236);
  assert.equal(words[0].id, 1);
  assert.ok(words[0].arabisht.includes("فِهْرِس"));
});
