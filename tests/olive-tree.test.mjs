import test from "node:test";
import assert from "node:assert/strict";
import { buildOliveTree } from "../app/js/olive-tree.js";

function buildCurriculumDataset(totalWords) {
  const words = [];
  for (let i = 1; i <= totalWords; i++) {
    const lecNum = Math.ceil(i / 15);
    const unitNum = Math.ceil(lecNum / 3);
    words.push({
      id: i,
      njesia: `Njësia ${unitNum}`,
      ligjerata: `${String(lecNum).padStart(3, "0")} Ligjërata ${lecNum}`,
      arabisht: "زَيْتُون",
      leximi: "Zaytūn",
      shqip: `Fjala ${i}`,
      kategoria: "Natyra",
    });
  }
  return words;
}

function makeProgressForCount(words, practisedCount) {
  const ts = "2026-12-10T10:00:00Z";
  const futureDue = "2026-12-20T04:00:00Z";
  const progressMap = new Map();

  for (let i = 0; i < practisedCount; i++) {
    const w = words[i];
    if (i % 5 === 0) {
      // Bud: reviewed once with "Përsërit" (reps = 0)
      progressMap.set(w.id, {
        repetitions: 0,
        interval_days: 0,
        lapses: 0,
        due_at: ts,
        last_reviewed_at: ts,
      });
    } else if (i % 5 === 1 || i % 5 === 2) {
      // Mastered: reps >= 3 && interval_days >= 7 (Gold Olive)
      progressMap.set(w.id, {
        repetitions: 3,
        interval_days: 7,
        lapses: 0,
        due_at: futureDue,
        last_reviewed_at: ts,
      });
    } else {
      // Learning: reps >= 1, below 7-day mastery (Olive Leaf)
      progressMap.set(w.id, {
        repetitions: 2,
        interval_days: 3,
        lapses: 0,
        due_at: futureDue,
        last_reviewed_at: ts,
      });
    }
  }
  return progressMap;
}

function countOccurrences(str, substr) {
  return str.split(substr).length - 1;
}

function assertOnlyCssVarColors(svg, label) {
  // No hardcoded hex colors anywhere in the SVG (#fff, #123456, #12345678)
  const hexMatches = svg.match(/#[0-9a-fA-F]{3,8}\b/g) || [];
  assert.deepEqual(hexMatches, [], `[${label}] Found hardcoded hex colors in SVG: ${hexMatches.join(", ")}`);

  // Every fill/stroke/stop-color attribute must use var(--tree-*), none, or url(#ot-*)
  const colorAttrRegex = /\b(?:fill|stroke|stop-color)="([^"]+)"/g;
  let match;
  while ((match = colorAttrRegex.exec(svg)) !== null) {
    const val = match[1];
    const allowed = val === "none" || val.startsWith("var(--tree-") || val.startsWith("url(#ot-");
    assert.ok(allowed, `[${label}] Unexpected color value "${val}" — must use CSS vars`);
  }
}

test("buildOliveTree renders cleanly, deterministically, and with CSS-var-only colors at 0, 1, 5, 45, 280, and 500 words", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const scales = [
    { practised: 0, total: 20, expectedStage: 0 },
    { practised: 1, total: 20, expectedStage: 1 },
    { practised: 5, total: 30, expectedStage: 2 },
    { practised: 45, total: 60, expectedStage: 3 },
    { practised: 280, total: 300, expectedStage: 4 },
    { practised: 500, total: 520, expectedStage: 4 },
  ];

  for (const sc of scales) {
    const words = buildCurriculumDataset(sc.total);
    const progressMap = makeProgressForCount(words, sc.practised);

    const treeA = buildOliveTree({ words, progressMap, now });
    const treeB = buildOliveTree({ words, progressMap, now });

    // Deterministic output
    assert.equal(treeA.svg, treeB.svg, `[${sc.practised} words] SVG output must be strictly deterministic`);
    assert.equal(treeA.stage, sc.expectedStage, `[${sc.practised} words] stage mismatch`);
    assert.equal(treeA.practisedCount, sc.practised);
    assert.equal(treeA.unseenCount, sc.total - sc.practised);
    assert.equal(
      treeA.budCount + treeA.learningCount + treeA.masteredCount,
      sc.practised,
      `[${sc.practised} words] tier counts must sum to practisedCount`
    );

    // Valid accessible SVG with role="img" and Albanian aria-label
    assert.ok(treeA.svg.includes('<svg class="olive-tree-svg"'), `[${sc.practised} words] missing svg root`);
    assert.ok(treeA.svg.includes('role="img"'), `[${sc.practised} words] missing role="img"`);
    assert.ok(treeA.svg.includes("aria-label="), `[${sc.practised} words] missing aria-label`);
    assert.ok(treeA.ariaLabel.includes(`${sc.practised} fjalë`), `[${sc.practised} words] aria-label should mention count`);

    // Zero hardcoded hex colors
    assertOnlyCssVarColors(treeA.svg, `${sc.practised} words`);

    // Consistent stage wrapper class across all 5 stages (ot-stage-0 .. ot-stage-4)
    assert.ok(
      treeA.svg.includes(`class="ot-stage-${sc.expectedStage}"`),
      `[${sc.practised} words] missing class="ot-stage-${sc.expectedStage}" wrapper`
    );

    if (sc.practised === 0) {
      assert.equal(treeA.budCount, 0);
      assert.equal(treeA.learningCount, 0);
      assert.equal(treeA.masteredCount, 0);
    } else if (sc.practised === 1) {
      assert.equal(treeA.budCount, 1);
      assert.equal(countOccurrences(treeA.svg, 'href="#ot-bud"'), 1);
    } else if (sc.practised <= 45) {
      // Stage 2–3 trunk highlight must stay strictly inside the rounded crown (no antenna past top)
      const hlMatch = treeA.svg.match(/class="ot-trunk-highlight" d="M 160 211 C [^"]+ 160 ([0-9.]+)"/);
      assert.ok(hlMatch, `[${sc.practised} words] missing .ot-trunk-highlight path`);
      assert.ok(Number(hlMatch[1]) >= 134, `[${sc.practised} words] trunk highlight extends too high: y=${hlMatch[1]}`);

      if (sc.practised === 5) {
        assert.ok(treeA.svg.includes('class="ot-balance-shoot"'), "single-unit Stage 2 must include balancing young shoot");
      }

      // Below LOD cap (132 leaves / 48 olives): exact 1:1 count of buds, leaves, mature leaves, and gold olives
      assert.equal(countOccurrences(treeA.svg, 'href="#ot-bud"'), treeA.budCount);
      assert.equal(countOccurrences(treeA.svg, 'href="#ot-leaf"'), treeA.learningCount);
      assert.equal(countOccurrences(treeA.svg, 'href="#ot-leaf-mature"'), treeA.masteredCount);
      assert.equal(countOccurrences(treeA.svg, 'href="#ot-olive"'), treeA.masteredCount);
    } else {
      // High word counts (280, 500): LOD caps rendered elements so SVG stays performant while still showing rich foliage + gold olives
      const renderedFoliage =
        countOccurrences(treeA.svg, 'href="#ot-bud"') +
        countOccurrences(treeA.svg, 'href="#ot-leaf"') +
        countOccurrences(treeA.svg, 'href="#ot-leaf-mature"');
      const renderedOlives = countOccurrences(treeA.svg, 'href="#ot-olive"');

      assert.ok(renderedFoliage > 40 && renderedFoliage <= 200, `[${sc.practised} words] LOD foliage count out of range: ${renderedFoliage}`);
      assert.ok(renderedOlives > 15 && renderedOlives <= 80, `[${sc.practised} words] LOD olive count out of range: ${renderedOlives}`);
    }
  }
});

test("buildOliveTree handles Undo stably (removing a word shrinks counts cleanly and re-adding restores identical SVG)", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const words = buildCurriculumDataset(30);
  const progressMap = makeProgressForCount(words, 15);

  const beforeUndo = buildOliveTree({ words, progressMap, now });
  const savedEntry = progressMap.get(7); // mastered word (index 6 -> 6 % 5 === 1)
  assert.ok(savedEntry, "word 7 should exist before undo");

  // Simulate Undo of word 7
  progressMap.delete(7);
  const afterUndo = buildOliveTree({ words, progressMap, now });

  assert.equal(afterUndo.practisedCount, beforeUndo.practisedCount - 1);
  assert.equal(afterUndo.masteredCount, beforeUndo.masteredCount - 1);
  assert.equal(afterUndo.learningCount, beforeUndo.learningCount);
  assert.equal(afterUndo.budCount, beforeUndo.budCount);
  assert.equal(countOccurrences(afterUndo.svg, 'href="#ot-olive"'), afterUndo.masteredCount);
  assertOnlyCssVarColors(afterUndo.svg, "after undo");

  // Re-applying word 7 restores the exact same SVG byte-for-byte
  progressMap.set(7, savedEntry);
  const restored = buildOliveTree({ words, progressMap, now });
  assert.equal(restored.svg, beforeUndo.svg);

  // Boundary Undo: 1 word -> 0 words transitions cleanly from stage 1 to stage 0
  const oneMap = makeProgressForCount(words, 1);
  assert.equal(buildOliveTree({ words, progressMap: oneMap, now }).stage, 1);
  oneMap.delete(1);
  const backToZero = buildOliveTree({ words, progressMap: oneMap, now });
  assert.equal(backToZero.stage, 0);
  assert.equal(backToZero.practisedCount, 0);
  assert.ok(backToZero.svg.includes('class="ot-stage-0"'));
});
