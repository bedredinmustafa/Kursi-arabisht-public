/**
 * Kursi Arabisht — Formatues i zgjuar për arabishten, zanoret (Tashkil) dhe kërkimin
 */

const ALL_TASHKEEL_RE = /[\u064B-\u065F\u0670]/g;
const VOWELS_KEEP_SHADDA_RE = /[\u064B-\u0650\u0652-\u065F\u0670]/g;

function wordCount(str) {
  return str.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * Heq ose ruan zanoret (tashkeel) pa ndryshuar shkronjat bazë:
 *  - "full": ruan të gjitha zanoret origjinale
 *  - "shadda": heq zanoret e shkurtra, ruan shedden (ّ)
 *  - "none": heq të gjitha shenjat diakritike (arabishtja reale e gazetave)
 */
export function applyTashkeelMode(text, mode = "full") {
  const s = String(text ?? "");
  if (mode === "none") return s.replace(ALL_TASHKEEL_RE, "");
  if (mode === "shadda") return s.replace(VOWELS_KEEP_SHADDA_RE, "");
  return s;
}

/**
 * Gjatësia vizuale e tekstit arabisht (duke injoruar shenjat e zanoreve që nuk zënë gjerësi).
 */
export function visibleArabicLength(text) {
  return String(text ?? "").replace(ALL_TASHKEEL_RE, "").trim().length;
}

/**
 * Normalizon tekstin shqip dhe arabisht për kërkim 0ms në Fjalor:
 * - Fal ë/e, ç/c në shqip
 * - Injoron tashkil-in dhe unifikon أ/إ/آ→ا, ة→ه, ى→ي në arabisht
 */
export function normalizeForSearch(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(ALL_TASHKEEL_RE, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ë/g, "e")
    .replace(/ç/g, "c")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

/**
 * Pastron tekstin arabisht për lexim zanor (Web Speech API fallback).
 */
export function buildSpokenArabicText(rawArabic) {
  let clean = String(rawArabic ?? "")
    .replace(/\.{2,}|…/g, " ")
    .replace(/ـ/g, "")
    .trim();

  let notePart = "";
  const parenMatch = clean.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (parenMatch && parenMatch[1].trim()) {
    clean = parenMatch[1].trim();
    notePart = parenMatch[2]
      .replace(/^\s*(?:ج|مثنى)\s*[:：]\s*/u, "")
      .trim();
  }

  const parts = [
    ...clean.split(/\s*(?:\/|—)\s*/),
    ...(notePart ? notePart.split(/\s*\/\s*/) : []),
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  return parts.join("، ");
}

/**
 * Ndan arabishten në rreshta të qartë:
 *  - Shënimet në kllapa "(ج: ...)" / "(مثنى: ...)" në rresht të veçantë poshtë
 *  - Frazat e dyfishta me " — " ose " / " në rreshta të veçantë
 *  - Përdor gjatësinë vizuale (pa numëruar tashkil-in) për zgjedhjen e madhësisë së fontit
 */
export function splitArabicDisplay(rawText, tashkeelMode = "full") {
  const text = applyTashkeelMode(String(rawText ?? "").trim(), tashkeelMode);
  if (!text) {
    return { primaryLines: [], note: "", longestLineLength: 0 };
  }

  let primary = text;
  let note = "";

  const parenMatch = primary.match(/^(.*?)\s*(\([^)]+\))\s*$/);
  if (parenMatch && parenMatch[1].trim()) {
    primary = parenMatch[1].trim();
    note = parenMatch[2].trim();
  }

  let primaryLines = [primary];

  if (primary.includes(" — ")) {
    const parts = primary.split(/\s+—\s+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      primaryLines = parts;
    }
  } else if (primary.includes(" / ")) {
    const parts = primary.split(/\s+\/\s+/).map((s) => s.trim()).filter(Boolean);
    const visLen = visibleArabicLength(primary);
    const allMultiWord = parts.length === 2 && parts.every((p) => wordCount(p) >= 2);
    const twoLongPhrases =
      parts.length === 2 && visLen >= 20 && parts.every((p) => visibleArabicLength(p) >= 6);

    if (allMultiWord || twoLongPhrases) {
      primaryLines = parts;
    }
  }

  const longestLineLength = Math.max(
    ...primaryLines.map((l) => visibleArabicLength(l)),
    0
  );

  return { primaryLines, note, longestLineLength };
}
