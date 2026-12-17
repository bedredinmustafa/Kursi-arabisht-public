/**
 * Kursi Arabisht — "Pema ime" (Pema deterministike e ullirit në SVG)
 * ---------------------------------------------------------------------------
 * Gjeneron një pemë ulliri organike, deterministike drejtpërdrejt nga progresi
 * i ruajtur (zero tabela të reja në databazë, zero pikë artificiale):
 *   - 5 faza artistike rritjeje (Farë/Fidan -> Fidan i ri -> Ulli i ri -> Ulli me fryte -> Kurorë e plotë)
 *   - Degë kryesore sipas Njësive (Njësia), degëza sipas Ligjëratave (me numër të qëndrueshëm)
 *   - 3 nivele botanike të ndershme sipas gjendjes së fjalës:
 *       • Syth (bud)          : fjalë e parë / Përsërit (last_reviewed_at, reps === 0)
 *       • Gjethe ulliri       : Në mësim (reps >= 1, ende < 7 ditë / 3 kujtime)
 *       • Ulli i artë         : E zotëruar (reps >= 3 && interval_days >= 7)
 *   - Përdor <defs> + <use> dhe LOD kurorë mbi ~120 fjalë që të qëndrojë e pastër
 *     dhe e shpejtë nga 1 fjalë deri në 600+ fjalë.
 *   - Përdor vetëm variabla CSS (--tree-*) për harmoni në Dark & Light Mode.
 */

import { computeCurriculumBreakdown, computeMasteryBreakdown, getWordMasteryTier } from "./srs.js";

function hashInt(n) {
  let x = (Number(n) | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function parseOrderNum(label, fallback = 1) {
  const m = String(label || "").match(/(\d+)/);
  return m ? Number(m[1]) : fallback;
}

function escapeAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function r1(n) {
  return Math.round(n * 10) / 10;
}

/**
 * Llogarit pikën (x, y) dhe tangjenten në një kurbë kuadratike Bézier P0->P1->P2.
 */
function quadPoint(p0, p1, p2, t) {
  const mt = 1 - t;
  const x = mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x;
  const y = mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y;
  const dx = 2 * mt * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
  const dy = 2 * mt * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { x, y, angle };
}

// Koordinata të kuruara artistikisht për deri 8 degë kryesore (Njësi) rreth trungut
const BOUGH_SLOTS = [
  { p0: { x: 158, y: 156 }, p1: { x: 112, y: 132 }, p2: { x: 64, y: 108 }, width: 5.2 },
  { p0: { x: 162, y: 152 }, p1: { x: 208, y: 128 }, p2: { x: 256, y: 104 }, width: 5.2 },
  { p0: { x: 159, y: 132 }, p1: { x: 120, y: 94 }, p2: { x: 82, y: 60 }, width: 4.4 },
  { p0: { x: 161, y: 130 }, p1: { x: 200, y: 92 }, p2: { x: 238, y: 58 }, width: 4.4 },
  { p0: { x: 160, y: 118 }, p1: { x: 156, y: 78 }, p2: { x: 158, y: 40 }, width: 4.0 },
  { p0: { x: 156, y: 170 }, p1: { x: 104, y: 162 }, p2: { x: 54, y: 146 }, width: 3.8 },
  { p0: { x: 164, y: 168 }, p1: { x: 216, y: 160 }, p2: { x: 266, y: 144 }, width: 3.8 },
  { p0: { x: 160, y: 116 }, p1: { x: 184, y: 76 }, p2: { x: 196, y: 42 }, width: 3.6 },
];

/**
 * Ndërton modelin e të dhënave dhe SVG-në e "Pema ime".
 */
export function buildOliveTree({ words = [], progressMap = new Map(), now = new Date() }) {
  const mastery = computeMasteryBreakdown(words, progressMap);
  const { units, lecturesDesc } = computeCurriculumBreakdown(words, progressMap, now);

  const activeLectures = lecturesDesc.filter((l) => l.practised > 0);
  const practisedCount = mastery.practised;
  const masteredCount = mastery.mastered;
  const learningCount = mastery.learning;
  const budCount = mastery.bud;

  // 5 faza artistike rritjeje
  let stage = 0; // 0 = farë/fidan fillestar (0 fjalë)
  if (practisedCount === 0) stage = 0;
  else if (practisedCount <= 4) stage = 1; // Fidan i sapoçelur
  else if (practisedCount <= 25) stage = 2; // Fidan i ri me degëza
  else if (practisedCount <= 100) stage = 3; // Ulli i ri me kurorë
  else stage = 4; // Kurorë e plotë mesdhetare (100–600+ fjalë)

  const unitsAsc = [...units].sort((a, b) => a.orderNum - b.orderNum);

  const ariaLabel =
    practisedCount === 0
      ? "Pema ime e ullirit: ende në fillim. 0 fjalë të ushtruara."
      : `Pema ime e ullirit: ${practisedCount} fjalë të ushtruara (${learningCount} në mësim, ${masteredCount} të zotëruara me ullinj të artë, ${budCount} të nisura) në ${activeLectures.length} ligjërata.`;

  // Definicionet e ripërdorshme SVG (<defs> + <use> për performancë të lartë në celular)
  const defs = `
    <defs>
      <radialGradient id="ot-aura" cx="50%" cy="46%" r="48%">
        <stop offset="0%" stop-color="var(--tree-aura)" stop-opacity="0.28" />
        <stop offset="100%" stop-color="var(--tree-aura)" stop-opacity="0" />
      </radialGradient>
      <g id="ot-bud">
        <path d="M 0 0 C 3 -3.5 6.5 -2.5 7.5 0 C 6.5 2.5 3 3.5 0 0 Z" fill="var(--tree-bud-fill)" stroke="var(--tree-bud-stroke)" stroke-width="0.9" />
      </g>
      <g id="ot-leaf">
        <path d="M 0 0 C 4 -4.5 11 -3.8 14.5 0 C 11 3.8 4 4.5 0 0 Z" fill="var(--tree-leaf-fill)" stroke="var(--tree-leaf-stroke)" stroke-width="0.7" />
        <path d="M 1.5 0 L 12.2 0" stroke="var(--tree-leaf-vein)" stroke-width="0.6" stroke-linecap="round" opacity="0.55" />
      </g>
      <g id="ot-leaf-mature">
        <path d="M 0 0 C 4.2 -4.8 11.8 -4.0 15.5 0 C 11.8 4.0 4.2 4.8 0 0 Z" fill="var(--tree-leaf-mature)" stroke="var(--tree-leaf-stroke)" stroke-width="0.7" />
        <path d="M 1.5 0 L 13 0" stroke="var(--tree-leaf-vein)" stroke-width="0.6" stroke-linecap="round" opacity="0.6" />
      </g>
      <g id="ot-olive">
        <ellipse cx="0" cy="0" rx="3.4" ry="4.4" fill="var(--tree-olive-fill)" stroke="var(--tree-olive-stroke)" stroke-width="0.75" />
        <ellipse cx="-1" cy="-1.3" rx="1.0" ry="1.4" fill="var(--tree-olive-shine)" opacity="0.75" />
      </g>
    </defs>`;

  // Toka e qetë horizontale (që edhe dita 1 të duket poetike, jo e zbrazët)
  const ground = `
    <ellipse cx="160" cy="112" rx="116" ry="82" fill="url(#ot-aura)" />
    <path d="M 52 214 Q 160 198 268 214" fill="none" stroke="var(--tree-ground)" stroke-width="2" stroke-linecap="round" opacity="0.65" />
    <ellipse cx="160" cy="214" rx="54" ry="5" fill="var(--tree-ground)" opacity="0.22" />`;

  let treeBody = "";

  if (stage === 0) {
    // Faza 0: Farë e qetë + lastar i parë gati për të çelur
    treeBody = `
      <g class="ot-stage-0">
        <path d="M 160 212 C 160 196 159 182 161 170" fill="none" stroke="var(--tree-trunk)" stroke-width="3.2" stroke-linecap="round" />
        <use href="#ot-bud" transform="translate(161, 171) rotate(-52) scale(1.15)" opacity="0.7" />
        <use href="#ot-bud" transform="translate(160, 179) rotate(-132) scale(0.95)" opacity="0.55" />
      </g>`;
  } else if (stage === 1) {
    // Faza 1: Fidan i parë (1–4 fjalë) — çdo fjalë shihet qartë si gjethe/syth/ulli i parë!
    const practisedWords = words.filter((w) => getWordMasteryTier(progressMap.get(w.id)) !== "unseen");
    const slots = [
      { x: 161, y: 162, rot: -42 },
      { x: 158, y: 174, rot: -138 },
      { x: 164, y: 148, rot: -26 },
      { x: 155, y: 154, rot: -152 },
    ];
    const itemsSvg = practisedWords
      .slice(0, 4)
      .map((w, idx) => {
        const tier = getWordMasteryTier(progressMap.get(w.id));
        const s = slots[idx];
        const useId = tier === "bud" ? "#ot-bud" : tier === "mastered" ? "#ot-leaf-mature" : "#ot-leaf";
        const olive =
          tier === "mastered"
            ? `<use href="#ot-olive" transform="translate(${r1(s.x + (s.rot < -90 ? -6 : 6))}, ${r1(s.y + 5)}) rotate(${s.rot < -90 ? 15 : -15})" />`
            : "";
        return `<use href="${useId}" class="ot-foliage-item" transform="translate(${s.x}, ${s.y}) rotate(${s.rot}) scale(1.15)" />${olive}`;
      })
      .join("");

    treeBody = `
      <g class="ot-stage-1">
        <path d="M 157 213 C 159 194 159 172 162 146" fill="none" stroke="var(--tree-trunk)" stroke-width="4.2" stroke-linecap="round" />
        <path d="M 160 176 C 152 168 148 162 145 156" fill="none" stroke="var(--tree-trunk)" stroke-width="2.2" stroke-linecap="round" opacity="0.85" />
        ${itemsSvg}
      </g>`;
  } else {
    // Fazat 2, 3, 4: Trung organik + Degë Njësish + Degëza Ligjëratash + Kurorë LOD
    const activeUnits = unitsAsc.filter((u) => u.practised > 0);
    const unitsToRender = activeUnits.length > 0 ? activeUnits : unitsAsc.slice(0, 1);

    const trunkWidth = stage === 2 ? 7 : stage === 3 ? 10 : 13;
    const minBoughY =
      unitsToRender.length > 0
        ? Math.min(
            ...unitsToRender.map(
              (u, idx) => BOUGH_SLOTS[(parseOrderNum(u.njesia, idx + 1) - 1) % BOUGH_SLOTS.length].p0.y
            )
          )
        : 152;
    const trunkTopY = Math.min(unitsToRender.length === 1 ? 142 : 126, minBoughY - 6);
    const topHalfW = trunkWidth * 0.28;
    const highlightTopY = trunkTopY + 10;

    const trunkSvg = `
      <path d="M ${r1(160 - trunkWidth * 0.9)} 214
               C ${r1(160 - trunkWidth * 0.55)} 188 ${r1(160 - trunkWidth * 0.44)} 166 ${r1(160 - topHalfW)} ${r1(trunkTopY)}
               Q 160 ${r1(trunkTopY - 4.2)} ${r1(160 + topHalfW)} ${r1(trunkTopY)}
               C ${r1(160 + trunkWidth * 0.44)} 166 ${r1(160 + trunkWidth * 0.55)} 188 ${r1(160 + trunkWidth * 0.95)} 214 Z"
            fill="var(--tree-trunk)" />
      <path class="ot-trunk-highlight" d="M 160 211 C 159.2 188 160.8 168 160 ${r1(highlightTopY)}"
            fill="none" stroke="var(--tree-trunk-highlight)" stroke-width="1.4" opacity="0.35" stroke-linecap="round" />`;

    // Kurorë e butë sfondi kur ka shumë fjalë (LOD mbi 60 fjalë që të duket plot jetë pa u bërë grumbull)
    let canopyBackdrop = "";
    if (practisedCount >= 35) {
      const canopyOpacity = Math.min(0.32, 0.1 + (practisedCount / 280) * 0.22);
      canopyBackdrop = `
        <g opacity="${r1(canopyOpacity)}">
          <ellipse cx="160" cy="96" rx="92" ry="52" fill="var(--tree-canopy-soft)" />
          <ellipse cx="112" cy="108" rx="58" ry="38" fill="var(--tree-canopy-soft)" />
          <ellipse cx="208" cy="106" rx="58" ry="38" fill="var(--tree-canopy-soft)" />
        </g>`;
    }

    const boughsParts = [];
    const foliageParts = [];
    const olivesParts = [];

    // Kur ka vetëm 1 Njësi aktive (p.sh. Faza 2), shto një lastar balancues në anën tjetër të kurorës
    if (unitsToRender.length === 1) {
      const firstSlotIdx = (parseOrderNum(unitsToRender[0].njesia, 1) - 1) % BOUGH_SLOTS.length;
      const firstBough = BOUGH_SLOTS[firstSlotIdx];
      const oppDir = firstBough.p2.x <= 160 ? 1 : -1;
      const sx0 = 160 + oppDir * 1.2;
      const sy0 = trunkTopY + 8;
      const sx1 = 160 + oppDir * 19;
      const sy1 = trunkTopY - 3;
      const sx2 = 160 + oppDir * 38;
      const sy2 = trunkTopY - 17;
      const lx1 = 160 + oppDir * 4;
      const ly1 = trunkTopY - 10;
      const lx2 = 160 + oppDir * 11;
      const ly2 = trunkTopY - 22;

      boughsParts.push(
        `<g class="ot-balance-shoot" opacity="0.86">
          <path d="M ${r1(sx0)} ${r1(sy0)} Q ${r1(sx1)} ${r1(sy1)} ${r1(sx2)} ${r1(sy2)}" fill="none" stroke="var(--tree-trunk)" stroke-width="2.4" stroke-linecap="round" />
          <path d="M 160 ${r1(trunkTopY + 1)} Q ${r1(lx1)} ${r1(ly1)} ${r1(lx2)} ${r1(ly2)}" fill="none" stroke="var(--tree-trunk)" stroke-width="2.0" stroke-linecap="round" />
          <ellipse cx="${r1(sx2 + oppDir * 2)}" cy="${r1(sy2 - 1)}" rx="3.4" ry="1.8" transform="rotate(${oppDir > 0 ? -28 : 28} ${r1(sx2 + oppDir * 2)} ${r1(sy2 - 1)})" fill="var(--tree-bud-fill)" stroke="var(--tree-bud-stroke)" stroke-width="0.6" opacity="0.65" />
          <ellipse cx="${r1(lx2 + oppDir * 1)}" cy="${r1(ly2 - 1.5)}" rx="3.0" ry="1.6" transform="rotate(${oppDir > 0 ? -55 : 55} ${r1(lx2 + oppDir * 1)} ${r1(ly2 - 1.5)})" fill="var(--tree-bud-fill)" stroke="var(--tree-bud-stroke)" stroke-width="0.6" opacity="0.6" />
        </g>`
      );
    }

    // Kufizim i butë LOD për numrin e elementeve SVG të dukshme (deri ~130 gjethe + ~45 ullinj të artë)
    const maxVisibleLeaves = 132;
    const maxVisibleOlives = 48;
    const leafSampleRate = practisedCount > maxVisibleLeaves ? maxVisibleLeaves / practisedCount : 1;
    const oliveSampleRate = masteredCount > maxVisibleOlives ? maxVisibleOlives / masteredCount : 1;

    unitsToRender.forEach((unit, uIdx) => {
      const slotIndex = (parseOrderNum(unit.njesia, uIdx + 1) - 1) % BOUGH_SLOTS.length;
      const bough = BOUGH_SLOTS[slotIndex];
      const growthRatio = Math.min(1, 0.42 + (unit.practised / Math.max(1, unit.total)) * 0.58);
      const endPt = quadPoint(bough.p0, bough.p1, bough.p2, growthRatio);
      const midCtrl = {
        x: bough.p0.x + (bough.p1.x - bough.p0.x) * growthRatio,
        y: bough.p0.y + (bough.p1.y - bough.p0.y) * growthRatio,
      };

      boughsParts.push(
        `<path d="M ${r1(bough.p0.x)} ${r1(bough.p0.y)} Q ${r1(midCtrl.x)} ${r1(midCtrl.y)} ${r1(endPt.x)} ${r1(endPt.y)}" fill="none" stroke="var(--tree-trunk)" stroke-width="${r1(bough.width * (stage === 2 ? 0.72 : 1))}" stroke-linecap="round" />`
      );

      // Degëzat e ligjëratave aktive brenda kësaj Njësie
      const unitLectures = [...unit.lectures]
        .filter((l) => l.practised > 0)
        .sort((a, b) => a.orderNum - b.orderNum);

      const unitWordList = words.filter((w) => (w.njesia || "Të tjera") === unit.njesia);
      const wordsByLecture = new Map();
      for (const w of unitWordList) {
        const tier = getWordMasteryTier(progressMap.get(w.id));
        if (tier === "unseen") continue;
        if (!wordsByLecture.has(w.ligjerata)) wordsByLecture.set(w.ligjerata, []);
        wordsByLecture.get(w.ligjerata).push({ word: w, tier });
      }

      unitLectures.forEach((lec, lIdx) => {
        const frac =
          unitLectures.length === 1
            ? Math.min(0.88, growthRatio * 0.85)
            : 0.25 + (lIdx / Math.max(1, unitLectures.length - 1)) * (growthRatio * 0.72);
        const anchor = quadPoint(bough.p0, bough.p1, bough.p2, Math.min(0.95, frac));
        const side = (lec.orderNum + lIdx) % 2 === 0 ? 1 : -1;
        const twigAngleRad = ((anchor.angle + side * 42) * Math.PI) / 180;
        const twigLen = stage === 2 ? 20 : 28;
        const tipX = anchor.x + Math.cos(twigAngleRad) * twigLen;
        const tipY = anchor.y + Math.sin(twigAngleRad) * twigLen;
        const ctrlX = (anchor.x + tipX) / 2 + side * 4;
        const ctrlY = (anchor.y + tipY) / 2 - 5;

        boughsParts.push(
          `<path d="M ${r1(anchor.x)} ${r1(anchor.y)} Q ${r1(ctrlX)} ${r1(ctrlY)} ${r1(tipX)} ${r1(tipY)}" fill="none" stroke="var(--tree-trunk)" stroke-width="1.8" stroke-linecap="round" opacity="0.88" />`
        );

        const lecEntries = wordsByLecture.get(lec.ligjerata) || [];
        lecEntries.forEach((entry, wIdx) => {
          const h1 = hashInt(entry.word.id * 31 + 7);
          const h2 = hashInt(entry.word.id * 97 + 13);

          // LOD sampling deterministike sipas ID-së së përhershme (Undo heq vetëm atë gjethe!)
          if (leafSampleRate < 1 && h1 > leafSampleRate && wIdx > 0) {
            // Megjithatë mund të shfaqë ullirin e artë nëse është i zotëruar
            if (entry.tier === "mastered" && h2 <= oliveSampleRate) {
              const tPos = 0.35 + h2 * 0.6;
              const pt = quadPoint(anchor, { x: ctrlX, y: ctrlY }, { x: tipX, y: tipY }, tPos);
              olivesParts.push(
                `<use href="#ot-olive" transform="translate(${r1(pt.x + (h1 - 0.5) * 14)}, ${r1(pt.y + (h2 - 0.5) * 12)}) scale(0.88)" />`
              );
            }
            return;
          }

          const tPos = lecEntries.length === 1 ? 0.85 : 0.22 + (wIdx / Math.max(1, lecEntries.length - 1)) * 0.78;
          const pt = quadPoint(anchor, { x: ctrlX, y: ctrlY }, { x: tipX, y: tipY }, Math.min(1, tPos));
          const leafSide = wIdx % 2 === 0 ? 1 : -1;
          const jitterX = (h1 - 0.5) * 10;
          const jitterY = (h2 - 0.5) * 9;
          const leafRot = pt.angle + leafSide * (32 + h1 * 28);
          const leafScale = entry.tier === "bud" ? 0.85 : 0.78 + h2 * 0.26;
          const useId =
            entry.tier === "bud"
              ? "#ot-bud"
              : entry.tier === "mastered"
                ? "#ot-leaf-mature"
                : "#ot-leaf";

          foliageParts.push(
            `<use href="${useId}" transform="translate(${r1(pt.x + jitterX)}, ${r1(pt.y + jitterY)}) rotate(${r1(leafRot)}) scale(${r1(leafScale)})" />`
          );

          if (entry.tier === "mastered" && (oliveSampleRate >= 1 || h2 <= oliveSampleRate)) {
            const ox = pt.x + jitterX + Math.cos((leafRot * Math.PI) / 180) * 6;
            const oy = pt.y + jitterY + Math.sin((leafRot * Math.PI) / 180) * 6 + 3;
            olivesParts.push(
              `<use href="#ot-olive" transform="translate(${r1(ox)}, ${r1(oy)}) rotate(${r1((h1 - 0.5) * 26)}) scale(0.86)" />`
            );
          }
        });
      });
    });

    treeBody = `<g class="ot-stage-${stage}">${canopyBackdrop}<g class="ot-boughs">${trunkSvg}${boughsParts.join("")}</g><g class="ot-leaves">${foliageParts.join("")}</g><g class="ot-olives">${olivesParts.join("")}</g></g>`;
  }

  const svg = `
    <svg class="olive-tree-svg" viewBox="0 0 320 228" role="img" aria-label="${escapeAttr(ariaLabel)}">
      ${defs}
      ${ground}
      ${treeBody}
    </svg>`;

  return {
    svg,
    stage,
    practisedCount,
    masteredCount,
    learningCount,
    budCount,
    unseenCount: mastery.unseen,
    activeLectureCount: activeLectures.length,
    totalWords: mastery.total,
    ariaLabel,
  };
}
