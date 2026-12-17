import test from "node:test";
import assert from "node:assert/strict";
import {
  applyTashkeelMode,
  buildSpokenArabicText,
  normalizeForSearch,
  splitArabicDisplay,
  visibleArabicLength,
} from "../app/js/format-arabic.js";

test("splitArabicDisplay separates plural/dual parentheses onto their own row", () => {
  const laptop = splitArabicDisplay("حَاسُوب (ج: حَوَاسِيب)");
  assert.deepEqual(laptop.primaryLines, ["حَاسُوب"]);
  assert.equal(laptop.note, "(ج: حَوَاسِيب)");
  assert.equal(laptop.longestLineLength, 5, "visibleArabicLength should ignore harakat marks");

  const dual = splitArabicDisplay("يَد (مثنى: يَدَان)");
  assert.deepEqual(dual.primaryLines, ["يَد"]);
  assert.equal(dual.note, "(مثنى: يَدَان)");
});

test("applyTashkeelMode strips vowels cleanly for unvoweled reading mode", () => {
  const voweled = "كَتَبَ / يَكْتُبُ";
  assert.equal(applyTashkeelMode(voweled, "full"), voweled);
  assert.equal(applyTashkeelMode(voweled, "none"), "كتب / يكتب");
  assert.equal(visibleArabicLength("كِتَاب"), 4);
});

test("splitArabicDisplay respects tashkeelMode='none'", () => {
  const res = splitArabicDisplay("حَاسُوب (ج: حَوَاسِيب)", "none");
  assert.deepEqual(res.primaryLines, ["حاسوب"]);
  assert.equal(res.note, "(ج: حواسيب)");
});

test("splitArabicDisplay puts long paired greetings and dialogue onto separate rows", () => {
  const salam = splitArabicDisplay("السَّلَامُ عَلَيْكُمْ / وَعَلَيْكُمُ السَّلَام");
  assert.equal(salam.primaryLines.length, 2);
  assert.equal(salam.note, "");

  const dua = splitArabicDisplay("جَزَاكَ اللهُ خَيْراً — وَإِيَّاك");
  assert.equal(dua.primaryLines.length, 2);
});

test("normalizeForSearch forgives Albanian diacritics and Arabic tashkeel/hamza", () => {
  assert.equal(normalizeForSearch("Përmbajtja e çantës"), "permbajtja e cantes");
  assert.equal(normalizeForSearch("كِتَاب"), normalizeForSearch("كتاب"));
  assert.equal(normalizeForSearch("أُسْرَة"), normalizeForSearch("اسره"));
});

test("buildSpokenArabicText cleans abbreviations for natural speech", () => {
  assert.equal(buildSpokenArabicText("حَاسُوب (ج: حَوَاسِيب)"), "حَاسُوب، حَوَاسِيب");
  assert.equal(buildSpokenArabicText("يَد (مثنى: يَدَان)"), "يَد، يَدَان");
});
