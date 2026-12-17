/**
 * Kursi Arabisht — Komponentët e Ndërfaqes v4 (Rreptësisht Shqip & Arabisht)
 * ---------------------------------------------------------------------------
 * - Burim i vetëm i së vërtetës për butonat "Fillo" (getDeckSnapshot)
 * - Shirit audio jashtë kartelës 3D (Dëgjo | 0.75×) + izolim a11y (inert/aria-hidden)
 * - Ruajtje e vlerave të formularit të hyrjes + gabime pranë fushës + shembull kartele opsional
 * - Përmbledhje sesioni me fjalë të kujtuara, datë të saktë përsëritjeje dhe Zhbëj
 * - "Pema ime" (Pema e ullirit SVG) në Progresi + shirit kompakt familjar
 * - Rikuperim kërkimi në Fjalor + filtër "✦ Lidhje me shqipen"
 * - Kuiz pa spoiler ilustrimi + rishikim i fjalëve të gabuara në fund
 */

import { SQ } from "./i18n-sq.js";
import { formatLectureBadge } from "./sync-parser.js";
import { applyTashkeelMode, normalizeForSearch, splitArabicDisplay } from "./format-arabic.js";
import {
  computeCurriculumBreakdown,
  computeMasteryBreakdown,
  filterWords,
  getDeckSnapshot,
  getLastStudiedTodayWord,
  getLatestLectureStats,
  getWordMasteryTier,
  isWordHard,
} from "./srs.js";
import { buildOliveTree } from "./olive-tree.js";
import { PROFILE_COLORS } from "./storage-client.js";

const LOGIN_PREVIEW_CARD = {
  id: 3,
  ligjerata: "001 Ligjërata 1",
  kategoria: "Libri",
  arabisht: "دَرْس",
  leximi: "Dars",
  shqip: "Mësim",
  cognate: 'Lidhje me shqipen: "ders" (mësim)',
  imageUrl: "./illustrations/003.png",
  audioUrl: "./audio/003.mp3?v=4",
};

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function themeIconSvg(theme) {
  const isDark = theme === "dark";
  return isDark
    ? `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`
    : `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`;
}

function themeToggleButton(theme) {
  const isDark = theme === "dark";
  const label = isDark ? SQ.themeDarkLabel : SQ.themeLightLabel;
  return `
    <button type="button" class="icon-btn icon-btn--square" data-action="toggle-theme" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
      ${themeIconSvg(theme)}
    </button>
  `;
}

function settingsToggleButton(isOpen) {
  return `
    <button type="button" class="icon-btn icon-btn--square ${isOpen ? "is-active" : ""}" data-action="toggle-settings" aria-label="${escapeHtml(SQ.settingsLabel)}" title="${escapeHtml(SQ.settingsLabel)}" aria-expanded="${isOpen}">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
    </button>
  `;
}

function logoutButton() {
  return `
    <button type="button" class="icon-btn" data-action="logout" aria-label="${escapeHtml(SQ.btnLogout)}" title="${escapeHtml(SQ.btnLogout)}">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
      <span class="logout-label">${escapeHtml(SQ.btnLogout)}</span>
    </button>
  `;
}

function speakerIcon(size = 16) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
}

function starIcon(filled, size = 16) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${filled ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
}

function homeIcon(size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9 21v-6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v6"/></svg>`;
}

function bookIcon(size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`;
}

function progressIcon(size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>`;
}

function filterIcon(size = 16) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="7" y1="12" x2="17" y2="12"/><line x1="10" y1="18" x2="14" y2="18"/></svg>`;
}

function pencilIcon(size = 16) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>`;
}

function backIcon(size = 16) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>`;
}

function headphonesIcon(size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>`;
}

function quizGridIcon(size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>`;
}

function matchLinkIcon(size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
}

function commuteWaveIcon(size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.5"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49"/><path d="M7.76 16.24a6 6 0 0 1 0-8.49"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/><path d="M4.93 19.07a10 10 0 0 1 0-14.14"/></svg>`;
}

function renderIllustration(word, size) {
  if (!word.imageUrl) return "";
  return `
    <img
      src="${escapeHtml(word.imageUrl)}"
      alt="${escapeHtml(word.shqip)}"
      width="${size}"
      height="${size}"
      draggable="false"
      data-illustration-img="true"
    />
  `;
}

function arabicFrontSizeClass(formatted) {
  const len = formatted.longestLineLength;
  const lineCount = formatted.primaryLines.length + (formatted.note ? 1 : 0);
  if (len > 20 || lineCount >= 3) return "is-long";
  if (len > 12 || formatted.primaryLines.length >= 2) return "is-medium";
  return "";
}

function arabicBackSizeClass(formatted) {
  return formatted.longestLineLength > 18 || formatted.primaryLines.length >= 2
    ? "is-long"
    : "";
}

function shqipSizeClass(text) {
  return String(text ?? "").length > 28 ? "is-long" : "";
}

function renderArabicContent(formatted) {
  const linesHtml = formatted.primaryLines
    .map((line) => `<span class="arabic-line">${escapeHtml(line)}</span>`)
    .join("");
  const noteHtml = formatted.note
    ? `<span class="arabic-note">${escapeHtml(formatted.note)}</span>`
    : "";
  return `${linesHtml}${noteHtml}`;
}

function getReturnLabel(focusReturnTab) {
  return focusReturnTab === "progress" ? SQ.btnBackToProgress : SQ.btnBackToHub;
}

/**
 * Dega botanike e Ullirit (për Profilin dhe Përmbledhjen e Sesionit) me gjethe të kuruara Bézier.
 */
function renderFamilyGardenSvg(activeDays) {
  const leafCount = Math.min(7, Math.max(0, activeDays));
  const leafPositions = [
    { x: 46, y: 34, rot: -38 },
    { x: 76, y: 26, rot: 26 },
    { x: 108, y: 33, rot: -30 },
    { x: 138, y: 25, rot: 28 },
    { x: 168, y: 31, rot: -26 },
    { x: 198, y: 25, rot: 24 },
    { x: 224, y: 29, rot: -12 },
  ];

  const leavesHtml = leafPositions
    .map((pos, idx) => {
      const lit = idx < leafCount;
      return `
        <g transform="translate(${pos.x}, ${pos.y}) rotate(${pos.rot})">
          <path
            d="M 0 0 C 5 -6 14 -5 20 0 C 14 5 5 6 0 0 Z"
            fill="${lit ? "var(--accent-gold)" : "var(--surface-subtle)"}"
            stroke="var(--accent-gold)"
            stroke-opacity="${lit ? "0.95" : "0.38"}"
            stroke-width="1.15"
          />
          <path
            d="M 2 0 L 16.5 0"
            stroke="${lit ? "var(--bg-deep)" : "var(--accent-gold)"}"
            stroke-opacity="${lit ? "0.35" : "0.28"}"
            stroke-width="0.75"
            stroke-linecap="round"
          />
        </g>
      `;
    })
    .join("");

  return `
    <svg class="family-branch-svg" viewBox="0 0 264 56" aria-hidden="true">
      <path d="M18 37 Q 88 23, 152 30 T 246 27" fill="none" stroke="var(--accent-gold)" stroke-opacity="0.68" stroke-width="1.9" stroke-linecap="round"/>
      ${leavesHtml}
    </svg>
  `;
}

/**
 * Shiriti kompakt 1-rresht i Degës së Familjes (përdoret në fund të "Pema ime" në Progresi
 * për të shmangur përplasjen e dy ilustrimeve të mëdha botanike në të njëjtin ekran).
 */
function renderFamilyStripFooter(familyWeekly) {
  const activeDays = Math.min(7, Math.max(0, familyWeekly?.activeDays || 0));
  const totalReviews = Number(familyWeekly?.totalReviews || 0);
  const dotsHtml = Array.from({ length: 7 }, (_, i) => {
    const lit = i < activeDays;
    return `<span class="family-strip-leaf ${lit ? "is-lit" : ""}" aria-hidden="true"></span>`;
  }).join("");

  return `
    <div class="family-strip-footer">
      <div class="family-strip-left">
        <div class="family-strip-dots" aria-hidden="true">${dotsHtml}</div>
        <span class="family-strip-text">${escapeHtml(SQ.familyStripShort(activeDays, totalReviews))}</span>
      </div>
      <button type="button" class="link-btn link-btn--subtle" data-action="open-profiles">
        ${escapeHtml(SQ.btnSwitchProfile)} →
      </button>
    </div>
  `;
}

/**
 * Popover-i i qetë i cilësimeve të studimit (ruhen veçmas për çdo profil).
 */
function renderSettingsPopover(prefs) {
  return `
    <div class="settings-popover" id="settings-popover" role="dialog" aria-label="${escapeHtml(SQ.settingsLabel)}">
      <div class="setting-row">
        <span class="setting-label">${escapeHtml(SQ.settingTashkeel)}</span>
        <div class="seg-group">
          <button type="button" class="seg-btn ${prefs.tashkeel === "full" ? "is-active" : ""}" data-action="set-pref" data-pref="tashkeel" data-value="full">${escapeHtml(SQ.tashkeelFull)}</button>
          <button type="button" class="seg-btn ${prefs.tashkeel === "none" ? "is-active" : ""}" data-action="set-pref" data-pref="tashkeel" data-value="none">${escapeHtml(SQ.tashkeelNone)}</button>
        </div>
      </div>

      <div class="setting-row">
        <span class="setting-label">${escapeHtml(SQ.settingLeximi)}</span>
        <div class="seg-group">
          <button type="button" class="seg-btn ${prefs.leximi === "always" ? "is-active" : ""}" data-action="set-pref" data-pref="leximi" data-value="always">${escapeHtml(SQ.leximiAlways)}</button>
          <button type="button" class="seg-btn ${prefs.leximi === "peek" ? "is-active" : ""}" data-action="set-pref" data-pref="leximi" data-value="peek">${escapeHtml(SQ.leximiPeek)}</button>
          <button type="button" class="seg-btn ${prefs.leximi === "hidden" ? "is-active" : ""}" data-action="set-pref" data-pref="leximi" data-value="hidden">${escapeHtml(SQ.leximiHidden)}</button>
        </div>
      </div>

      <div class="setting-row">
        <span class="setting-label">${escapeHtml(SQ.settingDirection)}</span>
        <div class="seg-group">
          <button type="button" class="seg-btn ${prefs.direction === "ar-sq" ? "is-active" : ""}" data-action="set-pref" data-pref="direction" data-value="ar-sq">${escapeHtml(SQ.dirArToSq)}</button>
          <button type="button" class="seg-btn ${prefs.direction === "sq-ar" ? "is-active" : ""}" data-action="set-pref" data-pref="direction" data-value="sq-ar">${escapeHtml(SQ.dirSqToAr)}</button>
        </div>
      </div>

      <div class="setting-row">
        <span class="setting-label">${escapeHtml(SQ.settingAutoAudio)}</span>
        <div class="seg-group">
          <button type="button" class="seg-btn ${prefs.autoAudio ? "is-active" : ""}" data-action="set-pref" data-pref="autoAudio" data-value="true">${escapeHtml(SQ.btnYes)}</button>
          <button type="button" class="seg-btn ${!prefs.autoAudio ? "is-active" : ""}" data-action="set-pref" data-pref="autoAudio" data-value="false">${escapeHtml(SQ.btnNo)}</button>
        </div>
      </div>
    </div>
  `;
}

export function renderSetupScreen({ theme }) {
  return `
    <div class="auth-wrap">
      <div class="auth-topbar">${themeToggleButton(theme)}</div>
      <div class="panel-card panel-card--relic summary-card">
        <div class="summary-emblem" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a7 7 0 0 0-7 7c0 2.38 1.19 4.47 3 5.74V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.26c1.81-1.27 3-3.36 3-5.74a7 7 0 0 0-7-7z"/><line x1="9" y1="21" x2="15" y2="21"/></svg>
        </div>
        <h1 class="panel-title">${escapeHtml(SQ.setupRequiredTitle)}</h1>
        <p class="panel-subtitle">${escapeHtml(SQ.setupRequiredBody)}</p>
        <div class="stack-actions">
          <button type="button" class="btn btn--primary" data-action="enter-demo">
            ${escapeHtml(SQ.btnOpenLocalPreview)}
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderAuthPreviewModal(flipped) {
  const c = LOGIN_PREVIEW_CARD;
  return `
    <div class="sheet-backdrop no-print" data-action="close-auth-preview" role="dialog" aria-modal="true" aria-label="${escapeHtml(SQ.authPreviewTitle)}">
      <div class="bottom-sheet auth-preview-sheet" data-stop-backdrop="true">
        <div class="sheet-handle" aria-hidden="true"></div>
        <div class="sheet-head">
          <h2 class="sheet-title">${escapeHtml(SQ.authPreviewTitle)}</h2>
          <button type="button" class="icon-btn icon-btn--square" data-action="close-auth-preview" aria-label="${escapeHtml(SQ.authPreviewClose)}">✕</button>
        </div>

        <div class="auth-preview-card ${flipped ? "is-revealed" : ""}">
          <span class="card-pill">${escapeHtml(formatLectureBadge(c.ligjerata))} • ${escapeHtml(c.kategoria)}</span>
          <div class="card-illustration card-illustration--preview">
            <img src="${escapeHtml(c.imageUrl)}" alt="${escapeHtml(c.shqip)}" width="128" height="128" draggable="false" />
          </div>
          <div class="auth-preview-arabic font-arabic" dir="rtl" lang="ar">${escapeHtml(c.arabisht)}</div>
          ${
            flipped
              ? `
            <div class="auth-preview-answer">
              <p class="card-leximi">${escapeHtml(c.leximi)}</p>
              <p class="card-shqip">${escapeHtml(c.shqip)}</p>
              <p class="card-cognate card-cognate--bridge">
                <span class="cognate-line" aria-hidden="true"></span>
                <span>✦ ${escapeHtml(c.cognate)}</span>
                <span class="cognate-line" aria-hidden="true"></span>
              </p>
            </div>
          `
              : `<p class="auth-preview-prompt">${escapeHtml(SQ.authPreviewPrompt)}</p>`
          }
        </div>

        <div class="row-actions" style="margin-top:14px">
          <button type="button" class="btn btn--secondary btn--sm" data-action="play-preview-audio">
            ${speakerIcon(15)} <span>${escapeHtml(SQ.btnPlayAudio)}</span>
          </button>
          <button type="button" class="btn btn--primary btn--sm" style="flex:1" data-action="toggle-auth-preview-flip">
            ${escapeHtml(flipped ? SQ.authPreviewFlipBack : SQ.authPreviewFlip)}
          </button>
        </div>
      </div>
    </div>
  `;
}

export function renderAuthScreen({
  theme,
  mode,
  error,
  fieldError = "",
  notice,
  busy,
  pendingEmail,
  draft = { email: "", classCode: "" },
  previewOpen = false,
  previewFlipped = false,
}) {
  // Gabimet e përgjithshme (jo të lidhura me një fushë specifike) shfaqen si alert sipër
  const topAlertHtml =
    error && !fieldError
      ? `<div class="alert alert--error" role="alert">${escapeHtml(error)}</div>`
      : notice
      ? `<div class="alert alert--success" role="status">${escapeHtml(notice)}</div>`
      : "";

  const inlineErr = (fieldName) =>
    error && fieldError === fieldName
      ? `<p class="field-error" id="auth-field-error" role="alert">${escapeHtml(error)}</p>`
      : "";

  const fieldAttrs = (fieldName) =>
    error && fieldError === fieldName
      ? `aria-invalid="true" aria-describedby="auth-field-error"`
      : "";

  const fieldClass = (fieldName) =>
    `form-input ${error && fieldError === fieldName ? "is-invalid" : ""}`;

  let bodyHtml = "";

  if (mode === "verify") {
    bodyHtml = `
      <div class="summary-card">
        <div class="summary-emblem" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
        </div>
        <h2 class="panel-title">${escapeHtml(SQ.signupSuccessTitle)}</h2>
        <p class="panel-subtitle">${escapeHtml(SQ.signupSuccessMsg)}</p>
        ${topAlertHtml}
        <div class="stack-actions">
          ${
            pendingEmail
              ? `<button type="button" class="btn btn--secondary" data-action="resend-confirmation" ${busy ? "disabled" : ""}>${escapeHtml(SQ.btnResendConfirmation)}</button>`
              : ""
          }
          <button type="button" class="btn btn--primary" data-action="auth-mode" data-mode="login">
            ${escapeHtml(SQ.btnBackToLogin)}
          </button>
        </div>
      </div>
    `;
  } else if (mode === "forgot") {
    bodyHtml = `
      <h2 class="panel-title">${escapeHtml(SQ.forgotTitle)}</h2>
      <p class="panel-subtitle">${escapeHtml(SQ.forgotDesc)}</p>
      ${topAlertHtml}
      <form id="forgot-form" novalidate>
        <div class="form-field">
          <label class="form-label" for="forgot-email">${escapeHtml(SQ.fieldEmail)}</label>
          <input class="${fieldClass("email")}" id="forgot-email" name="email" type="email" autocomplete="email" required value="${escapeHtml(draft.email || "")}" placeholder="${escapeHtml(SQ.placeholderEmail)}" ${fieldAttrs("email")} />
          ${inlineErr("email")}
        </div>
        <button type="submit" class="btn btn--primary" style="width:100%" ${busy ? "disabled" : ""}>
          ${escapeHtml(SQ.btnSendReset)}
        </button>
      </form>
      <div class="auth-footer-link">
        <button type="button" class="btn btn--link" data-action="auth-mode" data-mode="login">
          ${escapeHtml(SQ.btnBackToLogin)}
        </button>
      </div>
    `;
  } else if (mode === "recovery") {
    bodyHtml = `
      <h2 class="panel-title">${escapeHtml(SQ.recoveryTitle)}</h2>
      <p class="panel-subtitle">${escapeHtml(SQ.recoveryDesc)}</p>
      ${topAlertHtml}
      <form id="recovery-form" novalidate>
        <div class="form-field">
          <label class="form-label" for="new-password">${escapeHtml(SQ.fieldPassword)}</label>
          <input class="${fieldClass("password")}" id="new-password" name="password" type="password" autocomplete="new-password" required minlength="6" placeholder="${escapeHtml(SQ.placeholderPassword)}" ${fieldAttrs("password")} />
          ${inlineErr("password")}
        </div>
        <div class="form-field">
          <label class="form-label" for="new-password-confirm">${escapeHtml(SQ.fieldPasswordConfirm)}</label>
          <input class="${fieldClass("passwordConfirm")}" id="new-password-confirm" name="passwordConfirm" type="password" autocomplete="new-password" required minlength="6" placeholder="${escapeHtml(SQ.placeholderPasswordConfirm)}" ${fieldAttrs("passwordConfirm")} />
          ${inlineErr("passwordConfirm")}
        </div>
        <button type="submit" class="btn btn--primary" style="width:100%" ${busy ? "disabled" : ""}>
          ${escapeHtml(SQ.btnSaveNewPassword)}
        </button>
      </form>
    `;
  } else {
    const isSignup = mode === "signup";
    bodyHtml = `
      <div class="auth-tabs" role="tablist">
        <button type="button" role="tab" class="auth-tab ${!isSignup ? "is-active" : ""}" aria-selected="${!isSignup}" data-action="auth-mode" data-mode="login">
          ${escapeHtml(SQ.tabLogin)}
        </button>
        <button type="button" role="tab" class="auth-tab ${isSignup ? "is-active" : ""}" aria-selected="${isSignup}" data-action="auth-mode" data-mode="signup">
          ${escapeHtml(SQ.tabSignup)}
        </button>
      </div>

      ${topAlertHtml}

      <form id="${isSignup ? "signup-form" : "login-form"}" novalidate>
        <div class="form-field">
          <label class="form-label" for="auth-email">${escapeHtml(SQ.fieldEmail)}</label>
          <input class="${fieldClass("email")}" id="auth-email" name="email" type="email" autocomplete="email" required value="${escapeHtml(draft.email || "")}" placeholder="${escapeHtml(SQ.placeholderEmail)}" ${fieldAttrs("email")} />
          ${inlineErr("email")}
        </div>

        <div class="form-field">
          <label class="form-label" for="auth-password">${escapeHtml(SQ.fieldPassword)}</label>
          <input class="${fieldClass("password")}" id="auth-password" name="password" type="password" autocomplete="${isSignup ? "new-password" : "current-password"}" required minlength="6" placeholder="${escapeHtml(SQ.placeholderPassword)}" ${fieldAttrs("password")} />
          ${inlineErr("password")}
        </div>

        ${
          isSignup
            ? `
          <div class="form-field">
            <label class="form-label" for="auth-password-confirm">${escapeHtml(SQ.fieldPasswordConfirm)}</label>
            <input class="${fieldClass("passwordConfirm")}" id="auth-password-confirm" name="passwordConfirm" type="password" autocomplete="new-password" required minlength="6" placeholder="${escapeHtml(SQ.placeholderPasswordConfirm)}" ${fieldAttrs("passwordConfirm")} />
            ${inlineErr("passwordConfirm")}
          </div>
          <div class="form-field">
            <label class="form-label" for="auth-class-code">${escapeHtml(SQ.fieldClassCode)}</label>
            <input class="${fieldClass("classCode")}" id="auth-class-code" name="classCode" type="text" autocomplete="off" required value="${escapeHtml(draft.classCode || "")}" placeholder="${escapeHtml(SQ.placeholderClassCode)}" ${fieldAttrs("classCode")} />
            ${inlineErr("classCode")}
          </div>
        `
            : ""
        }

        <button type="submit" class="btn btn--primary" style="width:100%" ${busy ? "disabled" : ""}>
          ${escapeHtml(isSignup ? SQ.btnSignup : SQ.btnLogin)}
        </button>
      </form>

      ${
        !isSignup
          ? `
        <div class="auth-footer-link">
          <button type="button" class="btn btn--link" data-action="auth-mode" data-mode="forgot">
            ${escapeHtml(SQ.btnForgotPassword)}
          </button>
        </div>
      `
          : ""
      }
    `;
  }

  return `
    <div class="auth-wrap">
      <div class="auth-topbar">${themeToggleButton(theme)}</div>
      <div class="auth-brand">
        <h1 class="auth-brand-title">Kursi Arabisht</h1>
        <p class="auth-brand-sub">${escapeHtml(SQ.authBrandSubtitle)}</p>
      </div>
      <div class="panel-card panel-card--relic">
        ${bodyHtml}
      </div>
      ${
        mode === "login" || mode === "signup"
          ? `
        <div class="auth-preview-trigger">
          <button type="button" class="btn btn--link auth-preview-link" data-action="open-auth-preview">
            ✦ ${escapeHtml(SQ.authPreviewLink)}
          </button>
        </div>
      `
          : ""
      }
      ${previewOpen ? renderAuthPreviewModal(previewFlipped) : ""}
    </div>
  `;
}

export function renderProfilesScreen({
  theme,
  profiles,
  summaries,
  familyWeekly,
  editingProfile,
  error,
  busy,
  maxProfiles,
  isDemo,
}) {
  const isFirst = profiles.length === 0;
  const alertHtml = error ? `<div class="alert alert--error" role="alert">${escapeHtml(error)}</div>` : "";

  let contentHtml = "";

  if (editingProfile || isFirst) {
    const draft = editingProfile || {
      id: null,
      display_name: "",
      accent_color: PROFILE_COLORS[0].hex,
    };

    const swatchesHtml = PROFILE_COLORS.map(
      (c) => `
        <button
          type="button"
          class="color-swatch ${draft.accent_color === c.hex ? "is-selected" : ""}"
          style="background:${c.hex}"
          data-action="pick-color"
          data-color="${c.hex}"
          aria-label="${escapeHtml(c.label)}"
          title="${escapeHtml(c.label)}"
        ></button>
      `
    ).join("");

    contentHtml = `
      <h1 class="panel-title">${escapeHtml(isFirst ? SQ.profilesFirstTitle : draft.id ? SQ.btnEditProfile : SQ.btnAddProfile)}</h1>
      <p class="panel-subtitle">${escapeHtml(SQ.profilesFirstSubtitle)}</p>
      ${alertHtml}
      <form id="profile-form" novalidate>
        <input type="hidden" name="profileId" value="${escapeHtml(draft.id || "")}" />
        <input type="hidden" name="accentColor" id="profile-color-input" value="${escapeHtml(draft.accent_color)}" />
        <div class="form-field">
          <label class="form-label" for="profile-name-input">${escapeHtml(SQ.profileNameLabel)}</label>
          <input
            class="form-input"
            id="profile-name-input"
            name="displayName"
            type="text"
            maxlength="40"
            required
            value="${escapeHtml(draft.display_name)}"
            placeholder="${escapeHtml(SQ.profileNamePlaceholder)}"
          />
        </div>
        <div class="form-field">
          <span class="form-label">${escapeHtml(SQ.profileColorLabel)}</span>
          <div class="color-swatches">${swatchesHtml}</div>
        </div>
        <div class="row-actions">
          ${
            !isFirst
              ? `<button type="button" class="btn btn--ghost" data-action="cancel-profile-edit">${escapeHtml(SQ.btnCancel)}</button>`
              : ""
          }
          <button type="submit" class="btn btn--primary" ${busy ? "disabled" : ""}>
            ${escapeHtml(SQ.btnSaveProfile)}
          </button>
        </div>
      </form>
    `;
  } else {
    const tilesHtml = profiles
      .map((p) => {
        const initial = (p.display_name.trim()[0] || "?").toUpperCase();
        const stats = summaries.get(p.id) || { learned: 0, due: 0 };
        return `
          <div class="profile-tile" data-action="select-profile" data-profile-id="${escapeHtml(p.id)}" role="button" tabindex="0">
            <div class="profile-avatar" style="background:${escapeHtml(p.accent_color || PROFILE_COLORS[0].hex)}">
              ${escapeHtml(initial)}
            </div>
            <div class="profile-name">${escapeHtml(p.display_name)}</div>
            <div class="profile-meta">${escapeHtml(SQ.profileStatsSummary(stats.learned, stats.due))}</div>
            <div class="profile-tile-actions">
              <button type="button" class="mini-btn" data-action="edit-profile" data-profile-id="${escapeHtml(p.id)}">
                ${escapeHtml(SQ.btnEditProfile)}
              </button>
              ${
                profiles.length > 1
                  ? `<button type="button" class="mini-btn mini-btn--danger" data-action="delete-profile" data-profile-id="${escapeHtml(p.id)}">${escapeHtml(SQ.btnDeleteProfile)}</button>`
                  : ""
              }
            </div>
          </div>
        `;
      })
      .join("");

    const canAdd = profiles.length < maxProfiles;
    const gardenCaption =
      familyWeekly && familyWeekly.totalReviews > 0
        ? SQ.familyGardenSummary(familyWeekly.totalReviews, familyWeekly.activeDays)
        : SQ.familyGardenEmpty;

    contentHtml = `
      <h1 class="panel-title" style="text-align:center">${escapeHtml(SQ.profilesTitle)}</h1>
      <p class="panel-subtitle" style="text-align:center">${escapeHtml(SQ.profilesSubtitle)}</p>

      <div class="family-garden">
        ${renderFamilyGardenSvg(familyWeekly?.activeDays || 0)}
        <p class="family-garden-caption">${escapeHtml(gardenCaption)}</p>
      </div>

      ${alertHtml}
      <div class="profiles-grid">${tilesHtml}</div>
      <div class="stack-actions">
        ${
          canAdd
            ? `<button type="button" class="btn btn--secondary" data-action="new-profile">+ ${escapeHtml(SQ.btnAddProfile)}</button>`
            : `<p class="panel-subtitle" style="text-align:center;margin:0">${escapeHtml(SQ.profileLimitReached)}</p>`
        }
      </div>
    `;
  }

  return `
    <div class="auth-wrap">
      <div class="auth-topbar" style="max-width:580px;gap:8px">
        ${themeToggleButton(theme)}
        ${!isDemo ? logoutButton() : ""}
      </div>
      ${isDemo ? `<div class="info-banner">${escapeHtml(SQ.demoBannerText)}</div>` : ""}
      <div class="panel-card panel-card--relic profiles-panel">
        ${contentHtml}
      </div>
    </div>
  `;
}

function buildFilterSummary(filters, shuffle) {
  const parts = [];
  if (filters.smart === "starred") parts.push(SQ.filterSmartStarred);
  else if (filters.smart === "hard") parts.push(SQ.filterSmartHard);

  if (filters.ligjerata) parts.push(formatLectureBadge(filters.ligjerata));
  else if (filters.njesia) parts.push(filters.njesia);

  if (filters.kategoria) parts.push(filters.kategoria);
  if (shuffle) parts.push(SQ.shuffledTag);

  return parts.length > 0 ? parts.join(" • ") : SQ.filterScopeAll;
}

function countActiveFilters(filters, shuffle) {
  let n = 0;
  if (filters.njesia) n++;
  if (filters.ligjerata) n++;
  if (filters.kategoria) n++;
  if (filters.smart) n++;
  if (shuffle) n++;
  return n;
}

function renderRootHeader({ theme, profile, activeTab, settingsOpen, prefs }) {
  const tabTitle =
    activeTab === "dictionary"
      ? SQ.navDictionary
      : activeTab === "progress"
      ? SQ.navProgress
      : "Kursi Arabisht";

  return `
    <header class="app-header app-header--root no-print">
      <div class="header-left">
        <span class="desktop-brand-wordmark" aria-hidden="true">Kursi Arabisht</span>
        <button type="button" class="icon-btn profile-chip" data-action="open-profiles" title="${escapeHtml(SQ.btnSwitchProfile)}">
          <span class="profile-chip-dot" style="background:${escapeHtml(profile.accent_color || PROFILE_COLORS[0].hex)}"></span>
          <span class="profile-chip-name">${escapeHtml(profile.display_name)}</span>
        </button>
      </div>

      <div class="header-center">
        <h1 class="root-mobile-title">${escapeHtml(tabTitle)}</h1>
        <nav class="desktop-top-nav" aria-label="${escapeHtml(SQ.navHome)}">
          <button type="button" class="nav-pill ${activeTab === "home" ? "is-active" : ""}" data-action="switch-tab" data-tab="home">
            ${escapeHtml(SQ.navHome)}
          </button>
          <button type="button" class="nav-pill ${activeTab === "dictionary" ? "is-active" : ""}" data-action="switch-tab" data-tab="dictionary">
            ${escapeHtml(SQ.navDictionary)}
          </button>
          <button type="button" class="nav-pill ${activeTab === "progress" ? "is-active" : ""}" data-action="switch-tab" data-tab="progress">
            ${escapeHtml(SQ.navProgress)}
          </button>
        </nav>
      </div>

      <div class="header-right">
        ${themeToggleButton(theme)}
        <div class="settings-anchor">
          ${settingsToggleButton(settingsOpen)}
          ${settingsOpen ? renderSettingsPopover(prefs) : ""}
        </div>
      </div>
    </header>
  `;
}

function renderBottomNav({ activeTab, dueCount }) {
  return `
    <nav class="bottom-nav no-print" aria-label="${escapeHtml(SQ.navHome)}">
      <button type="button" class="bottom-nav-item ${activeTab === "home" ? "is-active" : ""}" data-action="switch-tab" data-tab="home">
        <span class="bottom-nav-icon">
          ${homeIcon(20)}
          ${dueCount > 0 ? `<span class="bottom-nav-dot" aria-hidden="true"></span>` : ""}
        </span>
        <span class="bottom-nav-label">${escapeHtml(SQ.navHome)}</span>
      </button>

      <button type="button" class="bottom-nav-item ${activeTab === "dictionary" ? "is-active" : ""}" data-action="switch-tab" data-tab="dictionary">
        <span class="bottom-nav-icon">${bookIcon(20)}</span>
        <span class="bottom-nav-label">${escapeHtml(SQ.navDictionary)}</span>
      </button>

      <button type="button" class="bottom-nav-item ${activeTab === "progress" ? "is-active" : ""}" data-action="switch-tab" data-tab="progress">
        <span class="bottom-nav-icon">${progressIcon(20)}</span>
        <span class="bottom-nav-label">${escapeHtml(SQ.navProgress)}</span>
      </button>
    </nav>
  `;
}

function renderFocusHeader({
  studyMode,
  counterText,
  progressPct,
  activeFilterCount,
  showToolsBtn,
  hasCurrentNote,
  settingsOpen,
  prefs,
}) {
  const modeTitle =
    studyMode === "listening"
      ? SQ.modeListening
      : studyMode === "quiz"
      ? SQ.modeQuiz
      : studyMode === "match"
      ? SQ.modeMatch
      : studyMode === "commute"
      ? SQ.btnCommute
      : SQ.modeCards;

  return `
    <header class="focus-header no-print">
      <button type="button" class="icon-btn focus-back-btn" data-action="exit-focus" aria-label="${escapeHtml(SQ.btnBack)}">
        ${backIcon(15)}
        <span>${escapeHtml(SQ.btnBack)}</span>
      </button>

      <div class="focus-progress-center">
        <div class="focus-progress-meta">
          <span class="focus-mode-label">${escapeHtml(modeTitle)}</span>
          <span class="focus-counter">${escapeHtml(counterText)}</span>
        </div>
        <div class="progress-track progress-track--thin" aria-hidden="true">
          <div class="progress-fill" style="width:${progressPct}%"></div>
        </div>
      </div>

      <div class="focus-header-actions">
        <button type="button" class="icon-btn icon-btn--square ${activeFilterCount > 0 ? "is-active" : ""}" data-action="open-filter-sheet" aria-label="${escapeHtml(SQ.btnFiltersToggle)}" title="${escapeHtml(SQ.btnFiltersToggle)}">
          ${filterIcon(16)}
          ${activeFilterCount > 0 ? `<span class="icon-badge-dot" aria-hidden="true"></span>` : ""}
        </button>

        ${
          showToolsBtn
            ? `
          <button type="button" class="icon-btn icon-btn--square ${hasCurrentNote ? "is-active" : ""}" data-action="open-tools-sheet" data-tab="trace" aria-label="${escapeHtml(SQ.btnToolsTitle)}" title="${escapeHtml(SQ.btnToolsTitle)}">
            ${pencilIcon(15)}
            ${hasCurrentNote ? `<span class="icon-badge-dot" aria-hidden="true"></span>` : ""}
          </button>
        `
            : ""
        }

        <div class="settings-anchor">
          ${settingsToggleButton(settingsOpen)}
          ${settingsOpen ? renderSettingsPopover(prefs) : ""}
        </div>
      </div>
    </header>
  `;
}

/**
 * Skeda 1: Kryefaqja — Një Hero i vetëm dinamik me numër të saktë kartelash (SSOT)
 * + shirit i qetë për përsëritjen e radhës dhe njoftim profili kur ndahet pajisja.
 */
function renderHubView({
  stats,
  profile,
  profilesCount,
  words,
  progressMap,
  filters,
  shuffle,
  maxNewCards = 15,
}) {
  const activeCount = countActiveFilters(filters, shuffle);
  const filterSummary = buildFilterSummary(filters, shuffle);
  const filteredSnap = getDeckSnapshot({ words, progressMap, filters, maxNewCards });
  const globalSnap =
    activeCount > 0 ? getDeckSnapshot({ words, progressMap, filters: {}, maxNewCards }) : filteredSnap;
  const latestLecture = getLatestLectureStats(words, progressMap, new Date(), maxNewCards);
  const lastStudiedToday = getLastStudiedTodayWord(words, progressMap);

  // Vendimi 1 (Pragu i zgjuar):
  // - Kur ka filtër aktiv -> karta kryesore pasqyron filtrin aktiv (kurrë 275 kur filtri ka 0!)
  // - Kur cardsDue < 5 dhe Ligjërata e javës ka fjalë të reja -> "Këtë javë në klasë" kryeson
  // - Kur cardsDue >= 5 ose Ligjërata e javës ka mbaruar -> "Përsëritja e ditës" kryeson
  const weeklyLeads =
    activeCount === 0 &&
    Boolean(latestLecture) &&
    latestLecture.unseen > 0 &&
    stats.cardsDue < 5;

  let primaryHeroHtml = "";
  let secondarySlotHtml = "";
  let desktopBottomBarHtml = "";

  if (activeCount > 0 && filteredSnap.state === "no_matches") {
    // Gjendje boshe e ndershme e filtrit — kurrë premtim fals 275!
    primaryHeroHtml = `
      <section class="hub-empty-hero">
        <span class="hub-empty-eyebrow">${escapeHtml(filterSummary)} · 0</span>
        <h2 class="hub-empty-title">${escapeHtml(SQ.dailyHeroEmptyFilterTitle)}</h2>
        <p class="hub-empty-sub">${escapeHtml(SQ.dailyHeroEmptyFilterSub(filterSummary))}</p>
        <div class="hub-empty-actions">
          <button type="button" class="btn btn--primary" data-action="clear-filter-and-start">
            ${escapeHtml(SQ.btnClearFilterAndStart(globalSnap.sessionCount || globalSnap.matchingCount))}
          </button>
          <button type="button" class="btn btn--ghost btn--sm" data-action="open-filter-sheet">
            ${escapeHtml(SQ.btnChangeFilters)}
          </button>
        </div>
      </section>
    `;
  } else if (weeklyLeads) {
    const weeklyRound = latestLecture.sessionCount || latestLecture.total;
    const weeklyMode = latestLecture.sessionCount > 0 ? "srs" : "practice_all";
    primaryHeroHtml = `
      <section class="hub-hero-card hub-hero-card--weekly">
        <div class="hub-hero-copy">
          <span class="hub-hero-eyebrow">✦ ${escapeHtml(SQ.weeklyBadge)}</span>
          <h2 class="hub-hero-title">${escapeHtml(formatLectureBadge(latestLecture.ligjerata))}</h2>
          <p class="hub-hero-sub">${escapeHtml(SQ.weeklyProgress(latestLecture.learned, latestLecture.total))}</p>
          <div class="hub-weekly-track hub-weekly-track--hero" aria-hidden="true">
            <div class="hub-weekly-fill" style="width:${latestLecture.percent}%"></div>
          </div>
        </div>
        <div class="hub-hero-btn-row">
          <button
            type="button"
            class="btn btn--gold hub-hero-main-btn"
            data-action="start-weekly"
            data-lecture="${escapeHtml(latestLecture.ligjerata)}"
            data-session-mode="${weeklyMode}"
          >
            <span>${escapeHtml(SQ.btnStartWithCount(weeklyRound))}</span>
            <span class="hub-hero-arrow" aria-hidden="true">→</span>
          </button>
          <button
            type="button"
            class="icon-btn icon-btn--hero-ghost"
            data-action="warmup-weekly-audio"
            data-lecture="${escapeHtml(latestLecture.ligjerata)}"
            aria-label="${escapeHtml(SQ.btnWarmupAudioTitle)}"
            title="${escapeHtml(SQ.btnWarmupAudioTitle)}"
          >
            ${headphonesIcon(18)}
          </button>
        </div>
      </section>
    `;

    // Nëse ka 1–4 kartela të skaduara, shfaq një shirit të qetë 1-rresht direkt poshtë
    if (stats.cardsDue > 0) {
      secondarySlotHtml = `
        <button type="button" class="hub-quiet-strip" data-action="enter-focus" data-mode="cards" data-session-mode="due_only">
          <span class="hub-quiet-strip-dot" aria-hidden="true"></span>
          <span class="hub-quiet-strip-text">${escapeHtml(SQ.dueQuietStrip(stats.cardsDue))}</span>
          <span class="hub-quiet-strip-arrow" aria-hidden="true">→</span>
        </button>
      `;
    } else if (stats.nextDue && stats.nextDue.daysUntil > 0) {
      secondarySlotHtml = `
        <div class="hub-next-review-card">
          <div class="hub-next-review-head">
            <span class="hub-next-review-label">${escapeHtml(SQ.nextReviewHeading)}</span>
            <strong class="hub-next-review-val">${escapeHtml(SQ.nextReviewLine(stats.nextDue.label, stats.nextDue.count))}</strong>
          </div>
          ${
            lastStudiedToday
              ? `<p class="hub-next-review-sub">${escapeHtml(SQ.desktopStudiedToday(lastStudiedToday.leximi, lastStudiedToday.shqip))}</p>`
              : ""
          }
        </div>
      `;
    } else {
      secondarySlotHtml = `
        <div class="hub-next-review-card hub-desktop-only">
          <div class="hub-next-review-head">
            <span class="hub-next-review-label">${escapeHtml(SQ.nextReviewHeading)}</span>
          </div>
          <p class="hub-next-review-sub">${escapeHtml(SQ.desktopNoReviewsYet)}</p>
        </div>
      `;
    }

    // Shiriti i gjerë i kompjuterit poshtë të dy kolonave (PDF f. 13: "Kartela të tjera")
    if (globalSnap.matchingCount > 0) {
      const otherRound = globalSnap.sessionCount || Math.min(maxNewCards, globalSnap.matchingCount);
      const otherSub =
        globalSnap.dueTotal > 0 || globalSnap.newTotal > 0
          ? SQ.desktopOtherCardsSub(globalSnap.newTotal || globalSnap.matchingCount)
          : SQ.dailyHeroDoneSub;
      desktopBottomBarHtml = `
        <section class="hub-desktop-other-cards">
          <div class="hub-desktop-other-copy">
            <strong class="hub-desktop-other-title">${escapeHtml(SQ.desktopOtherCardsTitle)}</strong>
            <span class="hub-desktop-other-sub">${escapeHtml(otherSub)}</span>
          </div>
          <button
            type="button"
            class="btn btn--primary"
            data-action="enter-focus"
            data-mode="cards"
            data-session-mode="${globalSnap.sessionCount > 0 ? "srs" : "practice_all"}"
          >
            ${escapeHtml(SQ.btnPracticeWithCount(otherRound))}
          </button>
        </section>
      `;
    }
  } else {
    const hasDailyWork = filteredSnap.sessionCount > 0;
    const heroTitle =
      activeCount > 0
        ? filterSummary
        : hasDailyWork
        ? SQ.dailyHeroTitle
        : SQ.dailyHeroDoneTitle;
    const heroSub = hasDailyWork
      ? SQ.dailyHeroSub(filteredSnap.dueTotal, filteredSnap.newTotal, filteredSnap.sessionCount)
      : filteredSnap.nextDue && filteredSnap.nextDue.daysUntil > 0
      ? SQ.emptyQueueNextReview(filteredSnap.nextDue.label, filteredSnap.nextDue.count)
      : SQ.dailyHeroDoneSub;
    const heroCta = hasDailyWork
      ? SQ.btnStartWithCount(filteredSnap.sessionCount)
      : SQ.btnPracticeWithCount(filteredSnap.matchingCount);
    const heroSessionMode = hasDailyWork ? "srs" : "practice_all";

    primaryHeroHtml = `
      <section class="hub-hero-card">
        <div class="hub-hero-copy">
          <span class="hub-hero-eyebrow">${escapeHtml(SQ.dailyHeroEyebrow)}</span>
          <h2 class="hub-hero-title">${escapeHtml(heroTitle)}</h2>
          <p class="hub-hero-sub">${escapeHtml(heroSub)}</p>
        </div>
        <button
          type="button"
          class="btn btn--gold hub-hero-main-btn"
          data-action="enter-focus"
          data-mode="cards"
          data-session-mode="${heroSessionMode}"
        >
          <span>${escapeHtml(heroCta)}</span>
          <span class="hub-hero-arrow" aria-hidden="true">→</span>
        </button>
      </section>
    `;

    // Kur Due SRS kryeson dhe ligjërata e javës ka ende fjalë të reja, shfaqe si rresht të qetë sekondar
    if (latestLecture && activeCount === 0) {
      const weeklyRound = latestLecture.sessionCount || latestLecture.total;
      secondarySlotHtml = `
        <section class="hub-weekly-ribbon">
          <div class="hub-weekly-ribbon-main">
            <span class="weekly-badge">✦ ${escapeHtml(SQ.weeklyBadge)} · ${escapeHtml(formatLectureBadge(latestLecture.ligjerata))}</span>
            <span class="weekly-meta">${escapeHtml(SQ.weeklyProgress(latestLecture.learned, latestLecture.total))}</span>
          </div>
          <div class="hub-weekly-ribbon-actions">
            <button
              type="button"
              class="icon-btn icon-btn--square"
              data-action="warmup-weekly-audio"
              data-lecture="${escapeHtml(latestLecture.ligjerata)}"
              aria-label="${escapeHtml(SQ.btnWarmupAudioTitle)}"
              title="${escapeHtml(SQ.btnWarmupAudioTitle)}"
            >
              ${headphonesIcon(15)}
            </button>
            <button
              type="button"
              class="btn btn--secondary btn--xs"
              data-action="start-weekly"
              data-lecture="${escapeHtml(latestLecture.ligjerata)}"
              data-session-mode="${latestLecture.sessionCount > 0 ? "srs" : "practice_all"}"
            >
              ${escapeHtml(SQ.btnStartWeeklyShort)} (${weeklyRound}) →
            </button>
          </div>
        </section>
      `;
    }
  }

  // Përshëndetje e qetë e profilit aktiv kur pajisja ndahet mes disa anëtarëve të familjes
  const multiProfileBannerHtml =
    profilesCount > 1
      ? `
      <div class="home-profile-bar" style="--active-profile-accent:${escapeHtml(profile.accent_color || PROFILE_COLORS[0].hex)}">
        <span class="home-profile-bar-text">
          <i class="profile-chip-dot" style="background:${escapeHtml(profile.accent_color || PROFILE_COLORS[0].hex)}"></i>
          ${escapeHtml(SQ.homeProfileGreeting(profile.display_name))}
        </span>
        <button type="button" class="link-btn link-btn--subtle" data-action="open-profiles">
          ${escapeHtml(SQ.btnSwitchProfile)} →
        </button>
      </div>
    `
      : "";

  return `
    <main class="hub-wrap">
      <div class="hub-col hub-col--primary">
        ${multiProfileBannerHtml}
        ${primaryHeroHtml}
        ${secondarySlotHtml}
      </div>

      <div class="hub-col hub-col--modes">
        <div class="hub-filter-row">
          <button type="button" class="hub-filter-capsule ${activeCount > 0 ? "is-filtered" : ""}" data-action="open-filter-sheet">
            <span class="hub-filter-left">
              ${filterIcon(15)}
              <span class="hub-filter-text">${escapeHtml(filterSummary)}</span>
            </span>
            <span class="hub-filter-right">
              <span class="hub-filter-count">${escapeHtml(SQ.wordCountShort(filteredSnap.matchingCount))}</span>
              <span class="hub-filter-caret" aria-hidden="true">▾</span>
            </span>
          </button>
          ${
            activeCount > 0
              ? `<button type="button" class="icon-btn icon-btn--square hub-filter-clear" data-action="reset-filters" aria-label="${escapeHtml(SQ.btnResetFilters)}" title="${escapeHtml(SQ.btnResetFilters)}">✕</button>`
              : ""
          }
        </div>

        <h3 class="hub-section-title">${escapeHtml(SQ.hubModesHeading)}</h3>

        <div class="hub-modes-grid">
          <button type="button" class="hub-mode-card" data-action="enter-focus" data-mode="listening">
            <span class="hub-mode-icon">${headphonesIcon(20)}</span>
            <strong class="hub-mode-title">${escapeHtml(SQ.modeListening)}</strong>
            <span class="hub-mode-sub">${escapeHtml(SQ.modeListeningSub)}</span>
          </button>

          <button type="button" class="hub-mode-card" data-action="enter-focus" data-mode="quiz">
            <span class="hub-mode-icon">${quizGridIcon(20)}</span>
            <strong class="hub-mode-title">${escapeHtml(SQ.modeQuiz)}</strong>
            <span class="hub-mode-sub">${escapeHtml(SQ.modeQuizSub)}</span>
          </button>

          <button type="button" class="hub-mode-card" data-action="enter-focus" data-mode="match">
            <span class="hub-mode-icon">${matchLinkIcon(20)}</span>
            <strong class="hub-mode-title">${escapeHtml(SQ.modeMatch)}</strong>
            <span class="hub-mode-sub">${escapeHtml(SQ.modeMatchSub)}</span>
          </button>

          <button type="button" class="hub-mode-card" data-action="enter-focus" data-mode="commute">
            <span class="hub-mode-icon">${commuteWaveIcon(20)}</span>
            <strong class="hub-mode-title">${escapeHtml(SQ.btnCommute)}</strong>
            <span class="hub-mode-sub">${escapeHtml(SQ.modeCommuteSub)}</span>
          </button>
        </div>
      </div>

      ${desktopBottomBarHtml}
    </main>
  `;
}

// Memoizim i lehtë për SVG-në e Pemës së Ullirit
let lastTreeCacheKey = "";
let lastTreeCacheResult = null;

function getMemoizedOliveTree(profileId, progressVersion, words, progressMap) {
  const key = `${profileId}:${progressVersion}:${words.length}`;
  if (key === lastTreeCacheKey && lastTreeCacheResult) {
    return lastTreeCacheResult;
  }
  const built = buildOliveTree({ words, progressMap });
  lastTreeCacheKey = key;
  lastTreeCacheResult = built;
  return built;
}

/**
 * Skeda 3: Progresi — "Pema ime" (Pema e Ullirit) si hero i vetëm botanik,
 * shirit kompakt i Degës së Familjes, 3 shtyllat e pastra të fjalorit, dhe degët e ligjëratave.
 */
function renderProgressView({
  profile,
  progressVersion = 0,
  stats,
  familyWeekly,
  words,
  progressMap,
  isDemo,
}) {
  const overall = computeMasteryBreakdown(words, progressMap);
  const masteredPct = overall.total > 0 ? Math.round((overall.mastered / overall.total) * 100) : 0;
  const learningPct = overall.total > 0 ? Math.round((overall.inLearningTotal / overall.total) * 100) : 0;
  const { lecturesDesc } = computeCurriculumBreakdown(words, progressMap);
  const tree = getMemoizedOliveTree(profile?.id || "anon", progressVersion, words, progressMap);

  const nextReviewHtml =
    stats.cardsDue > 0
      ? `
      <button type="button" class="progress-next-banner is-due" data-action="enter-focus" data-mode="cards" data-session-mode="due_only">
        <span>${escapeHtml(SQ.nextReviewHeading)}: <strong>${escapeHtml(SQ.nextReviewLine("Sot", stats.cardsDue))}</strong></span>
        <span>${escapeHtml(SQ.btnReviewDueCount(stats.cardsDue))} →</span>
      </button>
    `
      : stats.nextDue && stats.nextDue.daysUntil > 0
      ? `
      <div class="progress-next-banner">
        <span>${escapeHtml(SQ.nextReviewHeading)}: <strong>${escapeHtml(SQ.nextReviewLine(stats.nextDue.label, stats.nextDue.count))}</strong></span>
        <span class="progress-streak-chip">✦ ${escapeHtml(SQ.streakDays(stats.studyStreak))}</span>
      </div>
    `
      : `
      <div class="progress-next-banner">
        <span>${escapeHtml(SQ.statStreakLabel)}: <strong>${escapeHtml(SQ.streakDays(stats.studyStreak))}</strong></span>
        <span class="progress-grace-inline">${escapeHtml(SQ.streakGraceNote)}</span>
      </div>
    `;

  const lectureRowsHtml = lecturesDesc
    .map((lec) => {
      const mPct = lec.total > 0 ? Math.round((lec.mastered / lec.total) * 100) : 0;
      const lPct = lec.total > 0 ? Math.round((lec.learning / lec.total) * 100) : 0;
      let btnLabel = SQ.btnPracticeShort;
      let launchMode = "practice_all";
      let btnCls = "btn btn--secondary btn--xs";
      if (lec.dueCount > 0) {
        btnLabel = SQ.btnReviewDueCount(lec.dueCount);
        launchMode = "due_only";
        btnCls = "btn btn--primary btn--xs";
      } else if (lec.unseen > 0) {
        btnLabel = SQ.btnLearnNewCount(Math.min(15, lec.unseen));
        launchMode = "srs";
        btnCls = "btn btn--secondary btn--xs";
      }

      return `
        <div class="lecture-progress-row">
          <div class="lecture-progress-main">
            <div class="lecture-progress-head">
              <strong class="lecture-progress-name">
                ${escapeHtml(formatLectureBadge(lec.ligjerata))}
                ${lec.isLatest ? `<span class="mini-gold-tag">${escapeHtml(SQ.badgeNewest)}</span>` : ""}
                ${lec.dueCount > 0 ? `<span class="mini-due-tag">${lec.dueCount} ${escapeHtml(SQ.statDueLabel.toLowerCase())}</span>` : ""}
              </strong>
              <span class="lecture-progress-count">${lec.learned} / ${lec.total}</span>
            </div>
            <div class="mastery-track" aria-hidden="true">
              <div class="mastery-seg mastery-seg--mastered" style="width:${mPct}%"></div>
              <div class="mastery-seg mastery-seg--learning" style="width:${lPct}%"></div>
            </div>
          </div>
          <button
            type="button"
            class="${btnCls}"
            data-action="launch-lecture"
            data-lecture="${escapeHtml(lec.ligjerata)}"
            data-session-mode="${launchMode}"
          >
            ${escapeHtml(btnLabel)} →
          </button>
        </div>
      `;
    })
    .join("");

  return `
    <main class="progress-wrap">
      <div class="progress-col progress-col--left">
        <section class="panel-card panel-card--relic olive-tree-card">
          <div class="olive-tree-head">
            <div>
              <h2 class="olive-tree-title">${escapeHtml(SQ.treeTitle)}</h2>
              <p class="olive-tree-sub">${escapeHtml(SQ.treeSubtitle(tree.practisedCount, tree.masteredCount))}</p>
            </div>
            <button type="button" class="link-btn" data-action="scroll-to-branches">
              ${escapeHtml(SQ.btnViewBranches)} ↓
            </button>
          </div>

          <div class="olive-tree-stage">
            ${tree.svg}
          </div>

          ${
            tree.practisedCount === 0
              ? `<p class="olive-tree-hint">${escapeHtml(SQ.treeFirstWordHint)}</p>`
              : ""
          }

          <div class="tree-buckets-grid">
            <div class="tree-bucket">
              <strong class="tree-bucket-num">${overall.unseen}</strong>
              <span class="tree-bucket-label">${escapeHtml(SQ.treeLegendNew)}</span>
            </div>
            <div class="tree-bucket tree-bucket--learning">
              <strong class="tree-bucket-num">${overall.inLearningTotal}</strong>
              <span class="tree-bucket-label">${escapeHtml(SQ.treeLegendLearning)}</span>
            </div>
            <div class="tree-bucket tree-bucket--mastered">
              <strong class="tree-bucket-num">${overall.mastered}</strong>
              <span class="tree-bucket-label">${escapeHtml(SQ.treeLegendMastered)}</span>
            </div>
          </div>

          ${renderFamilyStripFooter(familyWeekly)}
        </section>

        ${nextReviewHtml}

        <section class="progress-smart-section">
          <h3 class="hub-section-title">${escapeHtml(SQ.progressSmartTitle)}</h3>
          <div class="smart-decks-grid">
            <button type="button" class="smart-deck-card ${stats.starredCount === 0 ? "is-empty" : ""}" data-action="launch-smart" data-smart="starred">
              <span class="smart-deck-icon is-star">${starIcon(true, 18)}</span>
              <strong class="smart-deck-title">${escapeHtml(SQ.progressStarredTitle)}</strong>
              <span class="smart-deck-meta">${escapeHtml(SQ.wordCountShort(stats.starredCount))}${stats.starredCount > 0 ? " →" : ""}</span>
            </button>

            <button type="button" class="smart-deck-card ${stats.hardCount === 0 ? "is-empty" : ""}" data-action="launch-smart" data-smart="hard">
              <span class="smart-deck-icon is-hard">✦</span>
              <strong class="smart-deck-title">${escapeHtml(SQ.progressHardTitle)}</strong>
              <span class="smart-deck-meta">${escapeHtml(SQ.wordCountShort(stats.hardCount))}${stats.hardCount > 0 ? " →" : ""}</span>
            </button>
          </div>
        </section>
      </div>

      <div class="progress-col progress-col--right" id="progress-lectures-section">
        <section class="panel-card panel-card--utility progress-lectures-card">
          <div class="progress-card-head">
            <h2 class="progress-card-title">${escapeHtml(SQ.progressLecturesTitle)}</h2>
            <span class="progress-total-pill">${escapeHtml(SQ.wordCountShort(overall.total))}</span>
          </div>

          <div class="mastery-bar-card mastery-bar-card--compact">
            <div class="mastery-bar-header">
              <span>${escapeHtml(SQ.progressOverallTitle)}</span>
              <span class="mastery-legend">
                <span><i class="legend-dot legend-dot--mastered"></i>${overall.mastered} ${escapeHtml(SQ.masteryMastered)}</span>
                <span><i class="legend-dot legend-dot--learning"></i>${overall.inLearningTotal} ${escapeHtml(SQ.masteryLearning)}</span>
                <span><i class="legend-dot legend-dot--new"></i>${overall.unseen} ${escapeHtml(SQ.masteryNew)}</span>
              </span>
            </div>
            <div class="mastery-track" aria-hidden="true">
              <div class="mastery-seg mastery-seg--mastered" style="width:${masteredPct}%"></div>
              <div class="mastery-seg mastery-seg--learning" style="width:${learningPct}%"></div>
            </div>
          </div>

          <div class="lecture-progress-list">
            ${lectureRowsHtml}
          </div>
        </section>

        ${
          !isDemo
            ? `
          <div class="progress-account-footer">
            <button type="button" class="btn btn--ghost btn--danger-soft" data-action="logout">
              ${escapeHtml(SQ.btnLogoutAccount)}
            </button>
          </div>
        `
            : ""
        }
      </div>
    </main>
  `;
}

/**
 * Skena e Kuizit me 4 Opsione:
 * - Ilustrimi fshihet derisa nxënësi të përgjigjet (pa spoiler vizual!).
 * - Fjalët e gabuara ruhen dhe ofrohet një rishikim i shkurtër në fund.
 */
function renderQuizStage({ quiz, prefs, focusReturnTab }) {
  const backLabel = getReturnLabel(focusReturnTab);

  if (!quiz || !quiz.current) {
    return `
      <main class="study-stage">
        <div class="panel-card panel-card--utility summary-card">
          <h2 class="panel-title">${escapeHtml(SQ.notEnoughWordsQuiz)}</h2>
          <div class="stack-actions">
            <button type="button" class="btn btn--primary" data-action="reset-filters">${escapeHtml(SQ.btnResetFilters)}</button>
            <button type="button" class="btn btn--ghost" data-action="exit-focus">← ${escapeHtml(backLabel)}</button>
          </div>
        </div>
      </main>
    `;
  }

  if (quiz.finished) {
    const missedCount = quiz.isRetryPass ? 0 : (quiz.missedWords?.length || 0);
    const title = quiz.isRetryPass ? SQ.quizRetryDoneTitle : SQ.quizDoneTitle;
    const scoreLine = quiz.isRetryPass
      ? SQ.quizScoreText(quiz.firstAttemptCorrect, quiz.firstAttemptTotal)
      : SQ.quizScoreText(quiz.correctCount, quiz.totalQuestions);
    const retryLine = quiz.isRetryPass
      ? `<p class="quiz-retry-sub">${escapeHtml(SQ.quizRetryRecoveredText(quiz.correctCount, quiz.totalQuestions))}</p>`
      : "";

    return `
      <main class="study-stage">
        <div class="panel-card panel-card--relic summary-card">
          <div class="summary-emblem" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h2 class="panel-title">${escapeHtml(title)}</h2>
          <p class="panel-subtitle">${escapeHtml(scoreLine)}</p>
          ${retryLine}
          <div class="stack-actions">
            ${
              missedCount > 0
                ? `<button type="button" class="btn btn--primary" data-action="retry-missed-quiz">${escapeHtml(SQ.btnRetryMissedQuiz(missedCount))}</button>`
                : ""
            }
            <button type="button" class="btn ${missedCount > 0 ? "btn--secondary" : "btn--primary"}" data-action="restart-quiz">${escapeHtml(SQ.btnNewQuiz)}</button>
            <button type="button" class="btn btn--ghost" data-action="exit-focus">← ${escapeHtml(backLabel)}</button>
          </div>
        </div>
      </main>
    `;
  }

  const q = quiz.current;
  const target = q.target;
  const formatted = splitArabicDisplay(target.arabisht, prefs.tashkeel);
  const answered = quiz.selectedWordId !== null;
  const pillText = `${formatLectureBadge(target.ligjerata)} • ${target.kategoria}`;

  const optionsHtml = q.options
    .map((opt) => {
      let cls = "quiz-option";
      if (answered) {
        if (opt.isCorrect) cls += " is-correct";
        else if (opt.wordId === quiz.selectedWordId) cls += " is-wrong";
      }
      return `
        <button type="button" class="${cls}" data-action="answer-quiz" data-word-id="${opt.wordId}" ${answered ? "disabled" : ""}>
          <span>${escapeHtml(opt.shqip)}</span>
        </button>
      `;
    })
    .join("");

  return `
    <main class="study-stage">
      <div class="panel-card panel-card--utility quiz-card ${answered ? "is-answered" : ""}">
        <div class="quiz-top-row">
          <div class="card-pill">${escapeHtml(pillText)}</div>
          <button type="button" class="audio-pill" data-action="play-audio" data-word-id="${target.id}" data-rate="1" aria-label="${escapeHtml(SQ.btnPlayAudioLabel)}">
            ${speakerIcon(15)}
          </button>
        </div>

        ${
          answered && target.imageUrl
            ? `<div class="quiz-illustration quiz-illustration--revealed">${renderIllustration(target, 96)}</div>`
            : ""
        }

        <h2 class="quiz-arabic font-arabic ${arabicFrontSizeClass(formatted)}" dir="rtl" lang="ar" data-action="play-audio" data-word-id="${target.id}" data-rate="1">
          ${renderArabicContent(formatted)}
        </h2>

        ${!answered ? `<p class="quiz-prompt">${escapeHtml(SQ.quizPrompt)}</p>` : ""}

        <div class="quiz-options">${optionsHtml}</div>
      </div>
    </main>
  `;
}

function renderMatchStage({ match, prefs, focusReturnTab }) {
  const backLabel = getReturnLabel(focusReturnTab);

  if (!match || match.words.length < 2) {
    return `
      <main class="study-stage">
        <div class="panel-card panel-card--utility summary-card">
          <h2 class="panel-title">${escapeHtml(SQ.notEnoughWordsQuiz)}</h2>
          <div class="stack-actions">
            <button type="button" class="btn btn--primary" data-action="reset-filters">${escapeHtml(SQ.btnResetFilters)}</button>
            <button type="button" class="btn btn--ghost" data-action="exit-focus">← ${escapeHtml(backLabel)}</button>
          </div>
        </div>
      </main>
    `;
  }

  const allMatched = match.matchedIds.size >= match.words.length;

  if (allMatched) {
    return `
      <main class="study-stage">
        <div class="panel-card panel-card--relic summary-card">
          <div class="summary-emblem" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h2 class="panel-title">${escapeHtml(SQ.matchRoundDone)}</h2>
          <div class="stack-actions">
            <button type="button" class="btn btn--primary" data-action="restart-match">${escapeHtml(SQ.btnNextMatch)}</button>
            <button type="button" class="btn btn--ghost" data-action="exit-focus">← ${escapeHtml(backLabel)}</button>
          </div>
        </div>
      </main>
    `;
  }

  const leftHtml = match.leftTiles
    .map((w) => {
      const matched = match.matchedIds.has(w.id);
      const selected = match.selectedLeftId === w.id;
      const wrong = match.wrongPair && match.wrongPair.leftId === w.id;
      const text = applyTashkeelMode(w.arabisht, prefs.tashkeel);
      return `
        <button
          type="button"
          class="match-tile match-tile--ar font-arabic ${matched ? "is-matched" : ""} ${selected ? "is-selected" : ""} ${wrong ? "is-wrong" : ""}"
          dir="rtl"
          lang="ar"
          data-action="pick-match-left"
          data-word-id="${w.id}"
          ${matched ? "disabled" : ""}
        >
          ${escapeHtml(text)}
        </button>
      `;
    })
    .join("");

  const rightHtml = match.rightTiles
    .map((w) => {
      const matched = match.matchedIds.has(w.id);
      const selected = match.selectedRightId === w.id;
      const wrong = match.wrongPair && match.wrongPair.rightId === w.id;
      return `
        <button
          type="button"
          class="match-tile match-tile--sq ${matched ? "is-matched" : ""} ${selected ? "is-selected" : ""} ${wrong ? "is-wrong" : ""}"
          data-action="pick-match-right"
          data-word-id="${w.id}"
          ${matched ? "disabled" : ""}
        >
          ${escapeHtml(w.shqip)}
        </button>
      `;
    })
    .join("");

  return `
    <main class="study-stage">
      <div class="panel-card panel-card--utility match-card">
        <h2 class="panel-title" style="text-align:center;font-size:20px">${escapeHtml(SQ.matchTitle)}</h2>
        <p class="panel-subtitle" style="text-align:center;margin-bottom:16px">${escapeHtml(SQ.matchSubtitle)}</p>
        <div class="match-grid">
          <div class="match-col">${leftHtml}</div>
          <div class="match-col">${rightHtml}</div>
        </div>
      </div>
    </main>
  `;
}

function renderCommuteStage({ commute, prefs, focusReturnTab }) {
  const backLabel = getReturnLabel(focusReturnTab);
  const word = commute?.words?.[commute.index] || null;
  if (!word) {
    return `
      <main class="study-stage">
        <div class="panel-card panel-card--utility summary-card">
          <h2 class="panel-title">${escapeHtml(SQ.emptyFilterTitle)}</h2>
          <div class="stack-actions">
            <button type="button" class="btn btn--primary" data-action="reset-filters">${escapeHtml(SQ.btnResetFilters)}</button>
            <button type="button" class="btn btn--ghost" data-action="exit-focus">← ${escapeHtml(backLabel)}</button>
          </div>
        </div>
      </main>
    `;
  }

  const arText = applyTashkeelMode(word.arabisht, prefs.tashkeel);
  const phaseText =
    commute.phase === "prompt" ? SQ.commutePhasePrompt : SQ.commutePhaseSpeak;

  return `
    <main class="study-stage">
      <div class="panel-card panel-card--relic commute-card commute-card--stage summary-card">
        <span class="card-pill">${escapeHtml(formatLectureBadge(word.ligjerata))} • ${escapeHtml(word.kategoria)}</span>

        <div class="commute-ring ${commute.running ? "is-breathing" : ""}">
          <span class="commute-shqip">${escapeHtml(word.shqip)}</span>
        </div>

        <p class="commute-phase">${escapeHtml(phaseText)}</p>

        <div class="commute-reveal ${commute.phase === "speak" ? "is-visible" : ""}">
          <div class="font-arabic commute-arabic" dir="rtl" lang="ar">${escapeHtml(arText)}</div>
          <div class="card-leximi">${escapeHtml(word.leximi)}</div>
        </div>
      </div>
    </main>
  `;
}

/**
 * Ndërton përmbajtjen dinamike të rezultateve të Fjalorit (përdoret edhe për përditësim të pjesshëm
 * gjatë shkrimit në kërkim, pa rindërtuar gjithë ekranin).
 */
export function renderDictionaryResults({ words, progressMap, cognates, dictState, prefs }) {
  const queryNorm = normalizeForSearch(dictState.query);
  const byLecture = dictState.ligjerata
    ? words.filter((w) => w.ligjerata === dictState.ligjerata)
    : words;

  const matchesQuery = (w) => {
    if (!queryNorm) return true;
    return (
      normalizeForSearch(w.shqip).includes(queryNorm) ||
      normalizeForSearch(w.arabisht).includes(queryNorm) ||
      normalizeForSearch(w.leximi).includes(queryNorm) ||
      normalizeForSearch(w.kategoria).includes(queryNorm)
    );
  };

  const filtered = byLecture.filter((w) => {
    const p = progressMap.get(w.id);
    if (dictState.status === "starred" && !p?.is_starred) return false;
    if (dictState.status === "hard" && !isWordHard(p)) return false;
    if (dictState.status === "cognates" && !cognates[String(w.id)]) return false;
    if (dictState.status === "learned" && (!p || p.repetitions < 1)) return false;
    if (dictState.status === "new" && p?.last_reviewed_at) return false;
    return matchesQuery(w);
  });

  const breakdown = computeMasteryBreakdown(byLecture, progressMap);
  const masteredPct = breakdown.total ? Math.round((breakdown.mastered / breakdown.total) * 100) : 0;
  const learningPct = breakdown.total ? Math.round((breakdown.inLearningTotal / breakdown.total) * 100) : 0;

  let rowsHtml = "";
  if (filtered.length === 0) {
    const hasFilterScope = Boolean(dictState.ligjerata || dictState.status !== "all");
    const globalMatches = queryNorm ? words.filter(matchesQuery).length : 0;

    const statusLabelMap = {
      starred: SQ.dictFilterStarred,
      hard: SQ.dictFilterHard,
      cognates: SQ.dictFilterCognates,
      learned: SQ.dictFilterLearned,
      new: SQ.dictFilterNew,
    };
    const activeFilterLabel =
      dictState.status !== "all"
        ? statusLabelMap[dictState.status] || SQ.filterScopeAll
        : dictState.ligjerata
        ? formatLectureBadge(dictState.ligjerata)
        : SQ.filterScopeAll;

    if (queryNorm && hasFilterScope && globalMatches > 0) {
      rowsHtml = `
        <div class="dict-recovery-wrap">
          <div class="dict-recovery-card">
            <h3 class="dict-recovery-title">${escapeHtml(SQ.dictEmptyFilterTitle(activeFilterLabel))}</h3>
            <p class="dict-recovery-sub">${escapeHtml(SQ.dictEmptyFoundOutside(dictState.query.trim(), globalMatches))}</p>
            <button type="button" class="btn btn--primary btn--sm" data-action="dict-reset-scope">
              ${escapeHtml(SQ.btnDictShowInAll)}
            </button>
          </div>
          <p class="dict-search-tip">${escapeHtml(SQ.dictSearchTip)}</p>
        </div>
      `;
    } else {
      rowsHtml = `
        <div class="dict-recovery-wrap">
          <div class="dict-recovery-card">
            <p class="dict-recovery-sub" style="margin:0 0 12px">${escapeHtml(SQ.dictEmpty)}</p>
            ${
              hasFilterScope || queryNorm
                ? `<button type="button" class="btn btn--secondary btn--sm" data-action="dict-reset-all">${escapeHtml(SQ.btnDictClearAll)}</button>`
                : ""
            }
          </div>
          <p class="dict-search-tip">${escapeHtml(SQ.dictSearchTip)}</p>
        </div>
      `;
    }
  } else {
    rowsHtml = filtered
      .map((w) => {
        const p = progressMap.get(w.id);
        const isStarred = Boolean(p?.is_starred);
        const arText = applyTashkeelMode(w.arabisht, prefs.tashkeel);
        const cognate = cognates[String(w.id)] || "";
        const tier = getWordMasteryTier(p);
        const masteryState =
          tier === "mastered" ? "mastered" : tier === "unseen" ? "new" : "learning";
        const masteryLabel =
          masteryState === "mastered"
            ? SQ.masteryMastered
            : masteryState === "learning"
            ? SQ.masteryLearning
            : SQ.masteryNew;

        return `
          <article class="dict-row">
            <div class="dict-row-main">
              <div class="dict-row-head">
                <span class="dict-arabic font-arabic" dir="rtl" lang="ar">${escapeHtml(arText)}</span>
                <span class="mastery-dot mastery-dot--${masteryState}" title="${escapeHtml(masteryLabel)}"></span>
              </div>
              <div class="dict-leximi">${escapeHtml(w.leximi)}</div>
              <div class="dict-shqip">${escapeHtml(w.shqip)}</div>
              ${cognate ? `<div class="dict-cognate">✦ ${escapeHtml(cognate)}</div>` : ""}
              <div class="dict-meta">${escapeHtml(formatLectureBadge(w.ligjerata))} • ${escapeHtml(w.kategoria)}</div>
            </div>
            <div class="dict-row-actions no-print">
              <button type="button" class="icon-btn icon-btn--square" data-action="play-audio" data-word-id="${w.id}" data-rate="1" aria-label="${escapeHtml(SQ.btnPlayAudioLabel)}">
                ${speakerIcon(15)}
              </button>
              <button type="button" class="icon-btn icon-btn--square ${isStarred ? "is-starred" : ""}" data-action="toggle-star" data-word-id="${w.id}" aria-label="${escapeHtml(isStarred ? SQ.btnStarRemove : SQ.btnStarAdd)}">
                ${starIcon(isStarred, 15)}
              </button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  return `
    <div class="mastery-bar-card">
      <div class="mastery-bar-header">
        <span>${escapeHtml(dictState.ligjerata ? formatLectureBadge(dictState.ligjerata) : SQ.filterAllLectures)} — ${escapeHtml(SQ.dictCount(filtered.length, byLecture.length))}</span>
        <span class="mastery-legend">
          <span><i class="legend-dot legend-dot--mastered"></i>${breakdown.mastered} ${escapeHtml(SQ.masteryMastered)}</span>
          <span><i class="legend-dot legend-dot--learning"></i>${breakdown.inLearningTotal} ${escapeHtml(SQ.masteryLearning)}</span>
          <span><i class="legend-dot legend-dot--new"></i>${breakdown.unseen} ${escapeHtml(SQ.masteryNew)}</span>
        </span>
      </div>
      <div class="mastery-track" aria-hidden="true">
        <div class="mastery-seg mastery-seg--mastered" style="width:${masteredPct}%"></div>
        <div class="mastery-seg mastery-seg--learning" style="width:${learningPct}%"></div>
      </div>
    </div>

    <div class="dict-list">${rowsHtml}</div>
  `;
}

function renderDictionaryView({ words, progressMap, cognates, dictState, prefs, filterOptions }) {
  const lectureOpts = filterOptions.lectures
    .map(
      (l) =>
        `<option value="${escapeHtml(l)}" ${dictState.ligjerata === l ? "selected" : ""}>${escapeHtml(formatLectureBadge(l))}</option>`
    )
    .join("");

  const statusChips = [
    ["all", SQ.dictFilterAll],
    ["starred", SQ.dictFilterStarred],
    ["hard", SQ.dictFilterHard],
    ["cognates", SQ.dictFilterCognates],
    ["learned", SQ.dictFilterLearned],
    ["new", SQ.dictFilterNew],
  ]
    .map(
      ([val, lbl]) =>
        `<button type="button" class="chip-btn ${dictState.status === val ? "is-active" : ""}" data-action="dict-status" data-status="${val}">${escapeHtml(lbl)}</button>`
    )
    .join("");

  return `
    <section class="dict-wrap">
      <div class="dict-toolbar no-print">
        <div class="dict-search-box">
          <input
            type="search"
            id="dict-search-input"
            class="form-input dict-search"
            value="${escapeHtml(dictState.query)}"
            placeholder="${escapeHtml(SQ.dictSearchPlaceholder)}"
            autocomplete="off"
          />
          ${
            dictState.query
              ? `<button type="button" class="dict-search-clear" data-action="dict-clear-query" aria-label="${escapeHtml(SQ.traceClear)}">✕</button>`
              : ""
          }
        </div>
        <select class="filter-select" id="dict-lecture-select" aria-label="${escapeHtml(SQ.filterAllLectures)}">
          <option value="">${escapeHtml(SQ.filterAllLectures)}</option>
          ${lectureOpts}
        </select>
        <button type="button" class="icon-btn" data-action="print-dictionary">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
          <span>${escapeHtml(SQ.btnPrintLecture)}</span>
        </button>
      </div>

      <div class="dict-chips no-print">${statusChips}</div>

      <div id="dict-results-slot">
        ${renderDictionaryResults({ words, progressMap, cognates, dictState, prefs })}
      </div>
    </section>
  `;
}

function renderToolsBottomSheet({ word, tab, personalNote, prefs }) {
  if (!word) return "";
  const arText = applyTashkeelMode(word.arabisht, prefs.tashkeel);

  return `
    <div class="sheet-backdrop no-print" data-action="close-tools-sheet" role="dialog" aria-modal="true" aria-label="${escapeHtml(SQ.btnToolsTitle)}">
      <div class="bottom-sheet" data-stop-backdrop="true">
        <div class="sheet-handle" aria-hidden="true"></div>

        <div class="sheet-head">
          <div class="seg-group seg-group--sheet">
            <button type="button" class="seg-btn ${tab === "trace" ? "is-active" : ""}" data-action="set-tools-tab" data-tab="trace">
              ✎ ${escapeHtml(SQ.toolsTabTrace)}
            </button>
            <button type="button" class="seg-btn ${tab === "note" ? "is-active" : ""}" data-action="set-tools-tab" data-tab="note">
              ${escapeHtml(SQ.toolsTabNote)}
            </button>
          </div>
          <button type="button" class="icon-btn icon-btn--square" data-action="close-tools-sheet" aria-label="${escapeHtml(SQ.traceClose)}">✕</button>
        </div>

        <p class="sheet-word-meta">${escapeHtml(word.shqip)} • <em>${escapeHtml(word.leximi)}</em></p>

        ${
          tab === "trace"
            ? `
          <div class="trace-canvas-wrap">
            <div class="trace-guide font-arabic" id="trace-guide" dir="rtl" lang="ar">${escapeHtml(arText)}</div>
            <canvas id="trace-canvas" class="trace-canvas" width="640" height="360"></canvas>
          </div>

          <div class="row-actions" style="margin-top:12px">
            <button type="button" class="btn btn--ghost btn--sm" data-action="toggle-trace-guide" id="btn-trace-guide">${escapeHtml(SQ.traceHideGuide)}</button>
            <button type="button" class="btn btn--secondary btn--sm" data-action="clear-trace">${escapeHtml(SQ.traceClear)}</button>
            <button type="button" class="btn btn--primary btn--sm" data-action="close-tools-sheet">${escapeHtml(SQ.traceClose)}</button>
          </div>
        `
            : `
          <div class="sheet-note-body">
            <p class="sheet-note-help">${escapeHtml(SQ.noteHelperText)}</p>
            <input
              type="text"
              id="sheet-note-input"
              class="form-input sheet-note-input"
              data-note-word-id="${word.id}"
              maxlength="200"
              value="${escapeHtml(personalNote)}"
              placeholder="✎ ${escapeHtml(SQ.notePlaceholder)}"
              aria-label="${escapeHtml(SQ.notePlaceholder)}"
            />
            <div class="row-actions" style="margin-top:14px">
              <button type="button" class="btn btn--primary btn--sm" data-action="close-tools-sheet">${escapeHtml(SQ.traceClose)}</button>
            </div>
          </div>
        `
        }
      </div>
    </div>
  `;
}

function renderFilterBottomSheet({
  open,
  words,
  progressMap,
  filters,
  filterOptions,
  shuffle,
  stats,
  expandedUnits,
}) {
  if (!open) return "";

  const latestLecture = getLatestLectureStats(words, progressMap);
  const { units } = computeCurriculumBreakdown(words, progressMap);
  const matchingCount = filterWords(words, filters, progressMap).length;
  const activeCount = countActiveFilters(filters, shuffle);

  const isWeeklyActive =
    Boolean(latestLecture) &&
    filters.ligjerata === latestLecture.ligjerata &&
    !filters.smart &&
    !filters.kategoria;

  const isAllActive = !filters.njesia && !filters.ligjerata && !filters.kategoria && !filters.smart;

  const unitsHtml = units
    .map((u) => {
      const isExpanded = expandedUnits.has(u.njesia);
      const isUnitSelected = filters.njesia === u.njesia && !filters.ligjerata;
      const hasSelectedLecture = u.lectures.some((l) => l.ligjerata === filters.ligjerata);
      const lectureChips = u.lectures
        .map((lec) => {
          const active = filters.ligjerata === lec.ligjerata;
          return `
            <button
              type="button"
              class="sheet-chip ${active ? "is-active" : ""}"
              data-action="pick-filter-lecture"
              data-lecture="${escapeHtml(lec.ligjerata)}"
              data-unit="${escapeHtml(u.njesia)}"
            >
              <span>${escapeHtml(formatLectureBadge(lec.ligjerata))}</span>
              <span class="sheet-chip-count">${lec.total}</span>
            </button>
          `;
        })
        .join("");

      return `
        <div class="unit-accordion ${isExpanded ? "is-open" : ""} ${isUnitSelected || hasSelectedLecture ? "has-active" : ""}">
          <button type="button" class="unit-accordion-head" data-action="toggle-filter-unit" data-unit="${escapeHtml(u.njesia)}" aria-expanded="${isExpanded}">
            <span class="unit-accordion-title">${escapeHtml(u.njesia)}</span>
            <span class="unit-accordion-meta">
              <span>${u.learned}/${u.total}</span>
              <span class="unit-accordion-caret" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
            </span>
          </button>
          ${
            isExpanded
              ? `
            <div class="unit-accordion-body">
              <button
                type="button"
                class="sheet-chip sheet-chip--unit ${isUnitSelected ? "is-active" : ""}"
                data-action="pick-filter-unit"
                data-unit="${escapeHtml(u.njesia)}"
              >
                ${escapeHtml(SQ.filterAllInUnit)} (${u.total})
              </button>
              ${lectureChips}
            </div>
          `
              : ""
          }
        </div>
      `;
    })
    .join("");

  const catChipsHtml = [
    `<button type="button" class="sheet-chip ${!filters.kategoria ? "is-active" : ""}" data-action="pick-filter-category" data-category="">${escapeHtml(SQ.dictFilterAll)}</button>`,
    ...filterOptions.categories.map(
      (c) =>
        `<button type="button" class="sheet-chip ${filters.kategoria === c ? "is-active" : ""}" data-action="pick-filter-category" data-category="${escapeHtml(c)}">${escapeHtml(c)}</button>`
    ),
  ].join("");

  return `
    <div class="sheet-backdrop no-print" data-action="close-filter-sheet" role="dialog" aria-modal="true" aria-label="${escapeHtml(SQ.filterSheetTitle)}">
      <div class="bottom-sheet bottom-sheet--tall" data-stop-backdrop="true">
        <div class="sheet-handle" aria-hidden="true"></div>

        <div class="sheet-head">
          <h2 class="sheet-title">${escapeHtml(SQ.filterSheetTitle)}</h2>
          <button type="button" class="icon-btn icon-btn--square" data-action="close-filter-sheet" aria-label="${escapeHtml(SQ.traceClose)}">✕</button>
        </div>

        <div class="sheet-scroll">
          <div class="sheet-section">
            <div class="sheet-section-label">${escapeHtml(SQ.filterQuickTitle)}</div>
            <div class="sheet-chips-wrap">
              <button type="button" class="sheet-chip ${isAllActive ? "is-active" : ""}" data-action="pick-filter-quick" data-quick="all">
                ${escapeHtml(SQ.filterSmartAll)}
              </button>
              ${
                latestLecture
                  ? `<button type="button" class="sheet-chip ${isWeeklyActive ? "is-active" : ""}" data-action="pick-filter-quick" data-quick="weekly" data-lecture="${escapeHtml(latestLecture.ligjerata)}">✦ ${escapeHtml(formatLectureBadge(latestLecture.ligjerata))}</button>`
                  : ""
              }
              <button type="button" class="sheet-chip ${filters.smart === "starred" ? "is-active" : ""}" data-action="pick-filter-quick" data-quick="starred">
                ${escapeHtml(SQ.filterSmartStarred)} (${stats.starredCount})
              </button>
              <button type="button" class="sheet-chip ${filters.smart === "hard" ? "is-active" : ""}" data-action="pick-filter-quick" data-quick="hard">
                ${escapeHtml(SQ.filterSmartHard)} (${stats.hardCount})
              </button>
            </div>
          </div>

          <div class="sheet-section">
            <div class="sheet-section-label">${escapeHtml(SQ.filterCurriculumTitle)}</div>
            <div class="unit-accordion-list">${unitsHtml}</div>
          </div>

          <div class="sheet-section">
            <div class="sheet-section-label">${escapeHtml(SQ.filterCategoryTitle)}</div>
            <div class="sheet-chips-wrap">${catChipsHtml}</div>
          </div>

          <div class="sheet-section sheet-shuffle-row">
            <span class="sheet-section-label" style="margin:0">${escapeHtml(SQ.btnShuffle)}</span>
            <button type="button" class="shuffle-btn ${shuffle ? "is-active" : ""}" data-action="toggle-shuffle" aria-pressed="${shuffle}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
              ${escapeHtml(shuffle ? SQ.btnYes : SQ.btnNo)}
            </button>
          </div>
        </div>

        <div class="sheet-footer">
          ${
            activeCount > 0
              ? `<button type="button" class="btn btn--ghost btn--sm" data-action="reset-filters">${escapeHtml(SQ.btnResetFilters)}</button>`
              : ""
          }
          <button type="button" class="btn btn--primary" style="flex:1" data-action="close-filter-sheet">
            ${escapeHtml(SQ.filterApplyBtn(matchingCount))}
          </button>
        </div>
      </div>
    </div>
  `;
}

/**
 * Shiriti i qetë i audios JASHTË kartelës 3D (Dëgjo | 0.75× Ngadalë).
 * Eliminon përfundimisht KA-02 (asnjë rrotullim aksidental i kartelës) dhe jep 0.75× edhe në ballë!
 */
function renderFocusAudioBar(currentCard, studyMode) {
  if (!currentCard) return "";
  // Në modalitetin "Dëgjim", balli ka orbitën e madhe; shiriti shfaqet sapo kartela rrotullohet
  const visibilityClass = studyMode === "listening" ? "focus-audio-bar--back-only" : "";
  return `
    <div class="focus-audio-bar ${visibilityClass} no-print" role="group" aria-label="${escapeHtml(SQ.btnPlayAudioLabel)}">
      <button type="button" class="audio-seg-btn" data-action="play-audio" data-word-id="${currentCard.id}" data-rate="1" aria-label="${escapeHtml(SQ.btnPlayAudioLabel)}">
        ${speakerIcon(14)}
        <span>${escapeHtml(SQ.btnPlayAudio)}</span>
        <kbd class="kbd-cap">R</kbd>
      </button>
      <span class="audio-seg-divider" aria-hidden="true"></span>
      <button type="button" class="audio-seg-btn" data-action="play-audio" data-word-id="${currentCard.id}" data-rate="0.75" aria-label="${escapeHtml(SQ.btnPlaySlow)}">
        <span>${escapeHtml(SQ.btnPlaySlow)}</span>
        <kbd class="kbd-cap">S</kbd>
      </button>
    </div>
  `;
}

/**
 * Paneli i poshtëm ergonomik me 1 rresht (Thumb Dock) + tabaka e përgjigjes së gabuar në Kuiz.
 */
function renderFocusDock({ studyMode, currentCard, canUndo, quiz, match, commute }) {
  if (studyMode === "cards" || studyMode === "listening") {
    if (!currentCard) return "";
    return `
      <div class="focus-dock no-print" id="focus-dock">
        <div class="focus-dock-inner">
          <div class="dock-front-row">
            <button type="button" class="action-btn action-btn--reveal" data-action="reveal-card">
              <span>${escapeHtml(SQ.btnRevealAnswer)}</span>
              <kbd class="kbd-cap kbd-cap--on-btn">${escapeHtml(SQ.keySpace)}</kbd>
            </button>
            ${
              canUndo
                ? `<button type="button" class="dock-icon-btn" data-action="undo-rating" aria-label="${escapeHtml(SQ.btnUndo)}" title="${escapeHtml(SQ.btnUndo)}">↩</button>`
                : ""
            }
          </div>

          <div class="dock-back-row">
            ${
              canUndo
                ? `<button type="button" class="dock-icon-btn" data-action="undo-rating" aria-label="${escapeHtml(SQ.btnUndo)}" title="${escapeHtml(SQ.btnUndo)}">↩</button>`
                : ""
            }
            <button type="button" class="action-btn action-btn--repeat" data-action="rate" data-rating="perserit">
              <kbd class="kbd-cap kbd-cap--on-btn">←</kbd>
              <span>${escapeHtml(SQ.btnRepeat)}</span>
            </button>
            <button type="button" class="action-btn action-btn--know" data-action="rate" data-rating="e_di">
              <span>${escapeHtml(SQ.btnKnow)}</span>
              <kbd class="kbd-cap kbd-cap--on-btn">→</kbd>
            </button>
          </div>
        </div>
        <p class="keyboard-hint">${escapeHtml(SQ.keyboardHint)}</p>
      </div>
    `;
  }

  if (studyMode === "quiz" && quiz && quiz.current && !quiz.finished) {
    const answered = quiz.selectedWordId !== null;
    if (!answered) return "";
    if (quiz.lastCorrect) {
      return `
        <div class="focus-dock no-print">
          <div class="focus-dock-inner focus-dock-inner--quiz is-correct">
            <span class="dock-quiz-msg">✓ ${escapeHtml(SQ.quizCorrectMsg)}</span>
            <button type="button" class="btn btn--primary btn--sm" data-action="next-quiz">${escapeHtml(SQ.quizNext)}</button>
          </div>
        </div>
      `;
    }
    return `
      <div class="focus-dock focus-dock--quiz-wrong no-print">
        <div class="quiz-wrong-tray">
          <div class="quiz-wrong-tray-copy">
            <span class="quiz-wrong-eyebrow">${escapeHtml(SQ.quizWrongHeading)}</span>
            <strong class="quiz-wrong-answer">${escapeHtml(quiz.current.target.shqip)}</strong>
            ${
              !quiz.isRetryPass
                ? `<span class="quiz-wrong-retry-note">${escapeHtml(SQ.quizWrongRetryNote)}</span>`
                : ""
            }
          </div>
          <button type="button" class="btn btn--primary quiz-wrong-next-btn" data-action="next-quiz">
            ${escapeHtml(SQ.quizNext)}
          </button>
        </div>
      </div>
    `;
  }

  if (studyMode === "match" && match && match.words.length >= 2 && match.matchedIds.size < match.words.length) {
    return `
      <div class="focus-dock no-print">
        <div class="focus-dock-inner focus-dock-inner--center">
          <span class="dock-status-pill">${escapeHtml(SQ.matchProgressText(match.matchedIds.size, match.words.length))}</span>
        </div>
      </div>
    `;
  }

  if (studyMode === "commute" && commute && commute.words.length > 0) {
    return `
      <div class="focus-dock no-print">
        <div class="focus-dock-inner">
          <button type="button" class="action-btn action-btn--know" data-action="toggle-commute-run">
            ${escapeHtml(commute.running ? SQ.commutePause : SQ.commuteResume)}
          </button>
          <button type="button" class="action-btn action-btn--repeat" data-action="exit-focus">
            ${escapeHtml(SQ.commuteStop)}
          </button>
        </div>
      </div>
    `;
  }

  return "";
}

/**
 * Ekrani Kryesor i Aplikacionit v4 (3 Skeda + Fokus i Qetë + Pema ime + Sirtarë).
 */
export function renderMainApp({
  theme,
  profile,
  profilesCount = 1,
  progressVersion = 0,
  isDemo,
  fromFallback,
  pendingSyncCount = 0,
  activeTab,
  inFocusMode,
  focusReturnTab = "home",
  studyMode,
  settingsOpen,
  filterSheetOpen,
  expandedUnits,
  toolsSheet,
  prefs,
  stats,
  familyWeekly,
  words,
  progressMap,
  cognates,
  filters,
  filterOptions,
  shuffle,
  session,
  recapExpanded = false,
  isFlipped,
  leximiRevealed,
  quiz,
  match,
  dictState,
  commute,
  canUndo,
  maxNewCards = 15,
}) {
  const currentCard = session.queue[0] || null;
  const activeFilterCount = countActiveFilters(filters, shuffle);
  const backLabel = getReturnLabel(focusReturnTab);

  let counterText = "0 fjalë";
  let progressPct = 0;

  if (studyMode === "quiz" && quiz && quiz.totalQuestions > 0) {
    const done = quiz.finished ? quiz.totalQuestions : quiz.index;
    const shown = quiz.finished ? quiz.totalQuestions : Math.min(quiz.totalQuestions, quiz.index + 1);
    counterText = `${String(shown).padStart(2, "0")} / ${String(quiz.totalQuestions).padStart(2, "0")}`;
    progressPct = Math.min(100, Math.round((done / quiz.totalQuestions) * 100));
  } else if (studyMode === "match" && match && match.words.length > 0) {
    counterText = `${match.matchedIds.size} / ${match.words.length}`;
    progressPct = Math.min(100, Math.round((match.matchedIds.size / match.words.length) * 100));
  } else if (studyMode === "commute" && commute && commute.words.length > 0) {
    counterText = `${commute.index + 1} / ${commute.words.length}`;
    progressPct = Math.min(100, Math.round(((commute.index + 1) / commute.words.length) * 100));
  } else {
    const totalInSession = session.initialTotal;
    const completedCount = session.completedCount;
    const displayIndex = currentCard
      ? Math.min(totalInSession, completedCount + 1)
      : totalInSession;
    // KA-01: Kur totalInSession === 0, progresi është 0% (jo 100% me shirit të artë fals!)
    progressPct =
      totalInSession > 0
        ? Math.min(100, Math.round((completedCount / totalInSession) * 100))
        : 0;
    counterText =
      totalInSession > 0
        ? `${String(displayIndex).padStart(2, "0")} / ${String(totalInSession).padStart(2, "0")}`
        : SQ.wordCountShort(0);
  }

  const bannerHtml = isDemo
    ? `<div class="info-banner no-print">${escapeHtml(SQ.demoBannerText)}</div>`
    : pendingSyncCount > 0
    ? `<div class="info-banner no-print">${escapeHtml(SQ.toastPendingSync)} (${pendingSyncCount})</div>`
    : fromFallback
    ? `<div class="info-banner no-print">${escapeHtml(SQ.offlineCopyNotice)}</div>`
    : "";

  const filterSheetHtml = renderFilterBottomSheet({
    open: filterSheetOpen,
    words,
    progressMap,
    filters,
    filterOptions,
    shuffle,
    stats,
    expandedUnits,
  });

  const toolsWord = toolsSheet?.open ? toolsSheet.word : null;
  const toolsNote = toolsWord ? progressMap.get(toolsWord.id)?.personal_note || "" : "";
  const toolsSheetHtml = toolsWord
    ? renderToolsBottomSheet({
        word: toolsWord,
        tab: toolsSheet.tab || "trace",
        personalNote: toolsNote,
        prefs,
      })
    : "";

  // 1. Ekrani i Fokusuar i Studimit
  if (inFocusMode) {
    const isCardMode = studyMode === "cards" || studyMode === "listening";
    const cardNote = currentCard ? progressMap.get(currentCard.id)?.personal_note || "" : "";

    const focusHeaderHtml = renderFocusHeader({
      studyMode,
      counterText,
      progressPct,
      activeFilterCount,
      showToolsBtn: isCardMode && Boolean(currentCard),
      hasCurrentNote: Boolean(cardNote),
      settingsOpen,
      prefs,
    });

    let stageHtml = "";

    if (studyMode === "quiz") {
      stageHtml = renderQuizStage({ quiz, prefs, focusReturnTab });
    } else if (studyMode === "match") {
      stageHtml = renderMatchStage({ match, prefs, focusReturnTab });
    } else if (studyMode === "commute") {
      stageHtml = renderCommuteStage({ commute, prefs, focusReturnTab });
    } else if (currentCard) {
      const pillText = `${formatLectureBadge(currentCard.ligjerata)} • ${currentCard.kategoria}`;
      const prog = progressMap.get(currentCard.id);
      const isStarred = Boolean(prog?.is_starred);
      const personalNote = prog?.personal_note || "";
      const cognate = cognates[String(currentCard.id)] || "";
      const isListeningMode = studyMode === "listening";
      const isSqFirst = !isListeningMode && prefs.direction === "sq-ar";
      const hasImage = Boolean(currentCard.imageUrl) && !isListeningMode;
      const textOnlyClass = hasImage ? "" : "card-face--text-only";
      const formattedArabic = splitArabicDisplay(currentCard.arabisht, prefs.tashkeel);
      const isFreePractice = session.mode === "practice_all";

      let leximiHtml = "";
      if (prefs.leximi === "always") {
        leximiHtml = `<p class="card-leximi">${escapeHtml(currentCard.leximi)}</p>`;
      } else if (prefs.leximi === "peek") {
        leximiHtml = leximiRevealed
          ? `<p class="card-leximi">${escapeHtml(currentCard.leximi)}</p>`
          : `<button type="button" class="leximi-peek-btn" data-action="reveal-leximi">${escapeHtml(SQ.leximiPeekHint)}</button>`;
      }

      let frontBodyHtml = "";
      if (isListeningMode) {
        frontBodyHtml = `
          <div class="listening-front">
            <button type="button" class="listening-orb" data-action="play-audio" data-word-id="${currentCard.id}" data-rate="1" aria-label="${escapeHtml(SQ.btnPlayAudioLabel)}">
              ${speakerIcon(36)}
            </button>
            <button type="button" class="audio-pill" data-action="play-audio" data-word-id="${currentCard.id}" data-rate="0.75">
              ${escapeHtml(SQ.btnPlaySlow)}
            </button>
            <p class="listening-prompt">${escapeHtml(SQ.listeningFrontPrompt)}</p>
          </div>
        `;
      } else if (isSqFirst) {
        frontBodyHtml = `
          ${
            hasImage
              ? `<div class="card-illustration card-illustration--front">${renderIllustration(currentCard, 200)}</div>`
              : ""
          }
          <h2 class="card-shqip-front ${shqipSizeClass(currentCard.shqip)}">${escapeHtml(currentCard.shqip)}</h2>
        `;
      } else {
        frontBodyHtml = `
          ${
            hasImage
              ? `<div class="card-illustration card-illustration--front">${renderIllustration(currentCard, 200)}</div>`
              : ""
          }
          <h2 class="card-arabic-front font-arabic ${arabicFrontSizeClass(formattedArabic)}" dir="rtl" lang="ar" data-speaking-word="${currentCard.id}">
            ${renderArabicContent(formattedArabic)}
          </h2>
        `;
      }

      const frontInactiveAttrs = isFlipped ? `inert aria-hidden="true"` : `aria-hidden="false"`;
      const backInactiveAttrs = !isFlipped ? `inert aria-hidden="true"` : `aria-hidden="false"`;
      const activeScopeLabel = buildFilterSummary(filters, shuffle);

      const desktopStudyRailHtml = `
        <aside class="desktop-study-rail no-print" aria-label="${escapeHtml(SQ.btnToolsTitle)}">
          <section class="desktop-rail-card">
            <div class="desktop-rail-head">
              <span class="desktop-rail-eyebrow">${escapeHtml(SQ.desktopRailScope)}</span>
              <button type="button" class="link-btn link-btn--subtle" data-action="open-filter-sheet">
                ${escapeHtml(SQ.btnChangeFilters)}
              </button>
            </div>
            <strong class="desktop-rail-scope-name">${escapeHtml(activeScopeLabel)}</strong>
            <span class="desktop-rail-scope-meta">${escapeHtml(counterText)} · ${escapeHtml(formatLectureBadge(currentCard.ligjerata))}</span>
          </section>

          <section class="desktop-rail-card">
            <div class="desktop-rail-head">
              <label class="desktop-rail-eyebrow" for="desktop-note-input">${escapeHtml(SQ.desktopRailNoteTitle)}</label>
            </div>
            <textarea
              id="desktop-note-input"
              class="desktop-note-textarea"
              data-note-word-id="${currentCard.id}"
              rows="3"
              maxlength="200"
              placeholder="✎ ${escapeHtml(SQ.notePlaceholder)}"
            >${escapeHtml(personalNote)}</textarea>
            <button type="button" class="btn btn--secondary btn--xs desktop-trace-btn" data-action="open-tools-sheet" data-tab="trace">
              ✎ ${escapeHtml(SQ.traceTitle)}
            </button>
          </section>

          <section class="desktop-rail-card desktop-rail-card--shortcuts">
            <span class="desktop-rail-eyebrow">${escapeHtml(SQ.desktopRailShortcutsTitle)}</span>
            <div class="desktop-shortcut-grid">
              <span><kbd class="kbd-cap kbd-cap--always">${escapeHtml(SQ.keySpace)}</kbd> ${escapeHtml(SQ.keyFlip)}</span>
              <span><kbd class="kbd-cap kbd-cap--always">←</kbd> ${escapeHtml(SQ.btnRepeat)}</span>
              <span><kbd class="kbd-cap kbd-cap--always">→</kbd> ${escapeHtml(SQ.btnKnow)}</span>
              <span><kbd class="kbd-cap kbd-cap--always">R</kbd> ${escapeHtml(SQ.keyAudio)}</span>
              <span><kbd class="kbd-cap kbd-cap--always">S</kbd> ${escapeHtml(SQ.keySlow)}</span>
              <span><kbd class="kbd-cap kbd-cap--always">Z</kbd> ${escapeHtml(SQ.btnUndo)}</span>
            </div>
          </section>
        </aside>
      `;

      stageHtml = `
        <main class="study-stage study-stage--focus study-stage--desk">
          <div class="study-desk-layout">
            <div class="study-desk-main">
              ${isFreePractice ? `<div class="practice-badge">${escapeHtml(SQ.freePracticeBadge)}</div>` : ""}

              <div class="card-scene" id="card-scene">
                <div class="swipe-badge swipe-badge--left" id="swipe-left">${escapeHtml(SQ.btnRepeat)}</div>
                <div class="swipe-badge swipe-badge--right" id="swipe-right">${escapeHtml(SQ.btnKnow)}</div>

                <div class="flashcard-3d ${isFlipped ? "is-flipped" : ""}" id="flashcard-3d">
                  <!-- Balli i kartelës (pa butona audio brenda -> pastër & zero KA-02) -->
                  <section class="card-face card-face--front ${textOnlyClass} ${cognate ? "has-cognate" : ""}" id="card-face-front" ${frontInactiveAttrs}>
                    <div class="card-top-bar">
                      <div class="card-pill">${escapeHtml(pillText)}</div>
                      <button type="button" class="star-btn ${isStarred ? "is-starred" : ""}" data-action="toggle-star" data-word-id="${currentCard.id}" aria-label="${escapeHtml(isStarred ? SQ.btnStarRemove : SQ.btnStarAdd)}">
                        ${starIcon(isStarred, 16)}
                      </button>
                    </div>

                    <div class="card-body-split ${hasImage ? "has-illustration" : ""}">
                      ${frontBodyHtml}
                    </div>

                    <div class="card-hint-wrap">
                      <span class="card-ornament" aria-hidden="true"></span>
                      <span class="card-tap-hint">${escapeHtml(SQ.cardTapHint)}</span>
                    </div>
                  </section>

                  <!-- Shpina e pastër e kartelës (e izoluar me inert kur është e mbyllur) -->
                  <section class="card-face card-face--back ${currentCard.imageUrl ? "" : "card-face--text-only"}" id="card-face-back" ${backInactiveAttrs}>
                    <div class="card-top-bar">
                      <div class="card-pill">${escapeHtml(pillText)}</div>
                      <button type="button" class="star-btn ${isStarred ? "is-starred" : ""}" data-action="toggle-star" data-word-id="${currentCard.id}" aria-label="${escapeHtml(isStarred ? SQ.btnStarRemove : SQ.btnStarAdd)}">
                        ${starIcon(isStarred, 16)}
                      </button>
                    </div>

                    <div class="card-body-split ${currentCard.imageUrl ? "has-illustration" : ""}">
                      ${
                        currentCard.imageUrl
                          ? `<div class="card-illustration card-illustration--back">${renderIllustration(currentCard, 132)}</div>`
                          : ""
                      }

                      <div class="card-back-lang">
                        <p class="card-arabic-back font-arabic ${arabicBackSizeClass(formattedArabic)}" dir="rtl" lang="ar" data-speaking-word="${currentCard.id}">
                          ${renderArabicContent(formattedArabic)}
                        </p>

                        ${leximiHtml}
                        <p class="card-shqip ${shqipSizeClass(currentCard.shqip)}">${escapeHtml(currentCard.shqip)}</p>
                        ${
                          cognate
                            ? `
                          <p class="card-cognate card-cognate--bridge">
                            <span class="cognate-line" aria-hidden="true"></span>
                            <span>✦ ${escapeHtml(cognate)}</span>
                            <span class="cognate-line" aria-hidden="true"></span>
                          </p>
                        `
                            : ""
                        }
                        ${
                          personalNote
                            ? `<button type="button" class="card-note-chip" data-action="open-tools-sheet" data-tab="note">✎ ${escapeHtml(personalNote)}</button>`
                            : ""
                        }
                      </div>
                    </div>
                  </section>
                </div>
              </div>

              ${renderFocusAudioBar(currentCard, studyMode)}
            </div>

            ${desktopStudyRailHtml}
          </div>
        </main>
      `;
    } else if (session.finishedWithReviews) {
      const difficultCount = session.difficultIds.size;
      const nextBatch = Math.min(session.maxNewCards, session.remainingNewCount);
      const recalled = Array.isArray(session.recalledWords) ? session.recalledWords : [];
      const spotlightList = recapExpanded ? recalled : recalled.slice(0, 3);
      const hasMoreRecalled = recalled.length > 3;

      const nextReviewLabel =
        stats.nextDue && stats.nextDue.daysUntil > 0
          ? SQ.nextReviewLine(stats.nextDue.label, stats.nextDue.count)
          : stats.cardsDue > 0
          ? SQ.nextReviewLine("Sot", stats.cardsDue)
          : "";

      const spotlightHtml =
        spotlightList.length > 0
          ? `
        <div class="recap-words-card">
          ${spotlightList
            .map(
              (item) => `
            <div class="recap-word-row">
              <span class="recap-word-ar font-arabic" dir="rtl" lang="ar">${escapeHtml(applyTashkeelMode(item.word.arabisht, prefs.tashkeel))}</span>
              <span class="recap-word-meta">
                <strong>${escapeHtml(item.word.shqip)}</strong>
                <span class="recap-word-lex">${escapeHtml(item.word.leximi)}</span>
              </span>
              ${
                item.nextIntervalLabel
                  ? `<span class="recap-word-due">${escapeHtml(item.nextIntervalLabel)}</span>`
                  : ""
              }
            </div>
          `
            )
            .join("")}
          ${
            hasMoreRecalled
              ? `
            <button type="button" class="link-btn recap-expand-btn" data-action="toggle-recap-expand">
              ${escapeHtml(recapExpanded ? SQ.sessionHideAllWords : SQ.sessionShowAllWords(recalled.length))}
            </button>
          `
              : ""
          }
        </div>
      `
          : "";

      stageHtml = `
        <main class="study-stage study-stage--focus">
          <div class="panel-card panel-card--relic summary-card summary-card--recap">
            ${
              session.unlockedTodayLeaf
                ? `
              <div class="recap-leaf-hero">
                ${renderFamilyGardenSvg(Math.max(1, familyWeekly?.activeDays || 1))}
              </div>
              <h2 class="panel-title">${escapeHtml(SQ.sessionDoneFirstLeaf)}</h2>
            `
                : `
              <div class="summary-emblem" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </div>
              <h2 class="panel-title">${escapeHtml(SQ.sessionDoneTitle)}</h2>
            `
            }
            <p class="panel-subtitle">${escapeHtml(SQ.sessionDoneSubtitle(session.completedCount || recalled.length))}</p>

            ${spotlightHtml}

            ${
              nextReviewLabel
                ? `<p class="recap-next-due">${escapeHtml(SQ.nextReviewHeading)}: <strong>${escapeHtml(nextReviewLabel)}</strong></p>`
                : ""
            }

            <div class="summary-grid">
              <div class="summary-box">
                <div class="summary-num">${session.knownClicks}</div>
                <div class="summary-label">${escapeHtml(SQ.sessionStatKnown)}</div>
              </div>
              <div class="summary-box">
                <div class="summary-num">${session.repeatClicks}</div>
                <div class="summary-label">${escapeHtml(SQ.sessionStatRepeat)}</div>
              </div>
            </div>

            ${
              canUndo
                ? `
              <div class="recap-undo-row">
                <button type="button" class="btn btn--link recap-undo-btn" data-action="undo-rating">
                  ↩ ${escapeHtml(SQ.btnUndoLastRating)}
                </button>
              </div>
            `
                : ""
            }

            <div class="stack-actions">
              ${
                difficultCount > 0
                  ? `<button type="button" class="btn btn--primary" data-action="repeat-difficult">${escapeHtml(SQ.btnRepeatDifficult)} (${difficultCount})</button>`
                  : nextBatch > 0
                  ? `<button type="button" class="btn btn--primary" data-action="continue-new">${escapeHtml(SQ.btnContinueNew(nextBatch))}</button>`
                  : `<button type="button" class="btn btn--primary" data-action="exit-focus">← ${escapeHtml(backLabel)}</button>`
              }
              ${
                difficultCount > 0 || nextBatch > 0
                  ? `<button type="button" class="btn btn--ghost" data-action="exit-focus">← ${escapeHtml(backLabel)}</button>`
                  : `<button type="button" class="btn btn--ghost" data-action="restart-all">${escapeHtml(SQ.btnRestartAll)}</button>`
              }
            </div>
          </div>
        </main>
      `;
    } else {
      // KA-01: Ndaj qartë "filtër bosh (0 fjalë)" nga "të gjitha kartelat për sot u kryen"!
      const hasFilters = Boolean(filters.njesia || filters.ligjerata || filters.kategoria || filters.smart);
      const isNoMatches = session.totalMatching === 0;
      const filterName = buildFilterSummary(filters, shuffle);
      const globalSnap = getDeckSnapshot({ words, progressMap, filters: {}, maxNewCards });

      if (isNoMatches) {
        stageHtml = `
          <main class="study-stage study-stage--focus">
            <div class="panel-card panel-card--utility summary-card summary-card--empty-filter">
              <div class="empty-filter-count">${escapeHtml(SQ.wordCountShort(0))}</div>
              <h2 class="panel-title">${escapeHtml(SQ.emptyFilterTitle)}</h2>
              <p class="panel-subtitle">${escapeHtml(SQ.emptyFilterSub(filterName))}</p>
              <div class="stack-actions">
                ${
                  hasFilters
                    ? `<button type="button" class="btn btn--primary" data-action="reset-filters">${escapeHtml(SQ.btnClearFilterAndStart(globalSnap.sessionCount || globalSnap.matchingCount))}</button>`
                    : ""
                }
                <button type="button" class="btn btn--secondary" data-action="open-filter-sheet">
                  ${escapeHtml(SQ.btnChangeFilters)}
                </button>
                <button type="button" class="btn btn--ghost" data-action="exit-focus">
                  ← ${escapeHtml(backLabel)}
                </button>
              </div>
            </div>
          </main>
        `;
      } else {
        const filteredSnap = getDeckSnapshot({ words, progressMap, filters, maxNewCards });
        const nextDueMsg =
          filteredSnap.nextDue && filteredSnap.nextDue.daysUntil > 0
            ? SQ.emptyQueueNextReview(filteredSnap.nextDue.label, filteredSnap.nextDue.count)
            : SQ.emptyQueueSubtitle;

        stageHtml = `
          <main class="study-stage study-stage--focus">
            <div class="panel-card panel-card--utility summary-card">
              <div class="summary-emblem" aria-hidden="true">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </div>
              <h2 class="panel-title">${escapeHtml(SQ.emptyQueueTitle)}</h2>
              <p class="panel-subtitle">${escapeHtml(nextDueMsg)}</p>
              <div class="stack-actions">
                <button type="button" class="btn btn--primary" data-action="restart-all">
                  ${escapeHtml(SQ.btnRestartAll)}
                </button>
                ${
                  hasFilters
                    ? `<button type="button" class="btn btn--ghost" data-action="reset-filters">${escapeHtml(SQ.btnResetFilters)}</button>`
                    : ""
                }
                <button type="button" class="btn btn--ghost" data-action="exit-focus">
                  ← ${escapeHtml(backLabel)}
                </button>
              </div>
            </div>
          </main>
        `;
      }
    }

    const focusDockHtml = renderFocusDock({
      studyMode,
      currentCard,
      canUndo,
      quiz,
      match,
      commute,
    });

    return `
      <div class="focus-workspace ${isFlipped ? "is-card-flipped" : ""}" id="focus-workspace">
        ${focusHeaderHtml}
        ${stageHtml}
        ${focusDockHtml}
      </div>
      ${filterSheetHtml}
      ${toolsSheetHtml}
    `;
  }

  // 2. Pamja me 3 Skeda Kryesore (Kryefaqja | Fjalori | Progresi)
  const rootHeaderHtml = renderRootHeader({
    theme,
    profile,
    activeTab,
    settingsOpen,
    prefs,
  });

  let tabContentHtml = "";
  if (activeTab === "dictionary") {
    tabContentHtml = renderDictionaryView({
      words,
      progressMap,
      cognates,
      dictState,
      prefs,
      filterOptions,
    });
  } else if (activeTab === "progress") {
    tabContentHtml = renderProgressView({
      profile,
      progressVersion,
      stats,
      familyWeekly,
      words,
      progressMap,
      isDemo,
    });
  } else {
    tabContentHtml = renderHubView({
      stats,
      profile,
      profilesCount,
      words,
      progressMap,
      filters,
      shuffle,
      maxNewCards,
    });
  }

  return `
    ${rootHeaderHtml}
    ${bannerHtml}
    <div class="root-tab-content">
      ${tabContentHtml}
    </div>
    ${renderBottomNav({ activeTab, dueCount: stats.cardsDue })}
    ${filterSheetHtml}
    ${toolsSheetHtml}
  `;
}
