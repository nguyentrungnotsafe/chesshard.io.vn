import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { LESSON_STAGES, TRUNG_LESSONS } from './trungLessons.ts';

const SQUARE_RE = /^[a-h][1-8]$/;
const ORIGINAL_IDS = [
  'control-center',
  'develop-knight',
  'castle-safety',
  'italian-game',
  'defend-scholars-mate',
  'anti-sicilian-open',
  'knight-fork',
  'bishop-pin',
  'rook-skewer',
  'king-opposition',
  'back-rank-mate',
  'promotion-race',
];

test('TRUNG_LESSONS contains exactly 100 unique sequentially ordered lessons (25 per stage)', () => {
  assert.equal(TRUNG_LESSONS.length, 100);

  const ids = new Set<string>();
  const orders: number[] = [];
  for (const lesson of TRUNG_LESSONS) {
    assert.ok(!ids.has(lesson.id), `Duplicate lesson id: ${lesson.id}`);
    ids.add(lesson.id);
    orders.push(lesson.order);
  }

  for (let i = 0; i < 100; i += 1) {
    assert.equal(orders[i], i + 1, `Expected order ${i + 1} at index ${i}, got ${orders[i]} (${TRUNG_LESSONS[i].id})`);
  }

  for (const origId of ORIGINAL_IDS) {
    assert.ok(ids.has(origId), `Original lesson id missing: ${origId}`);
  }

  for (const stage of LESSON_STAGES) {
    const count = TRUNG_LESSONS.filter((l) => l.stage === stage.id).length;
    assert.equal(count, 25, `Stage ${stage.id} expected 25 lessons, got ${count}`);
  }
});

test('Every lesson has legal FEN, legal expected moves with exact SAN labels, valid arrows, and clean copy', () => {
  const issues: string[] = [];

  for (const lesson of TRUNG_LESSONS) {
    let baseChess: Chess;
    try {
      baseChess = new Chess(lesson.initialFen);
    } catch (err) {
      issues.push(`#${lesson.order} ${lesson.id}: invalid FEN "${lesson.initialFen}" (${String(err)})`);
      continue;
    }

    if (lesson.orientation !== baseChess.turn()) {
      issues.push(
        `#${lesson.order} ${lesson.id}: orientation "${lesson.orientation}" != FEN turn "${baseChess.turn()}"`,
      );
    }

    if (lesson.steps.length < 1) {
      issues.push(`#${lesson.order} ${lesson.id}: has no steps`);
      continue;
    }

    for (const arrow of lesson.introArrows ?? []) {
      if (!SQUARE_RE.test(arrow.from) || !SQUARE_RE.test(arrow.to)) {
        issues.push(`#${lesson.order} ${lesson.id}: invalid introArrow ${arrow.from}->${arrow.to}`);
      }
    }

    for (const step of lesson.steps) {
      for (const expected of step.expectedMoves) {
        const testChess = new Chess(lesson.initialFen);
        try {
          const result = testChess.move({
            from: expected.from,
            to: expected.to,
            promotion: expected.promotion,
          });
          if (!result) {
            issues.push(`#${lesson.order} ${lesson.id}: illegal move ${expected.from}${expected.to}`);
          } else if (result.san !== expected.sanLabel) {
            issues.push(
              `#${lesson.order} ${lesson.id}: SAN mismatch for ${expected.from}${expected.to} (expected "${expected.sanLabel}", actual "${result.san}")`,
            );
          }
        } catch (err) {
          issues.push(
            `#${lesson.order} ${lesson.id}: move threw for ${expected.from}${expected.to} "${expected.sanLabel}" (${String(err)})`,
          );
        }
      }

      for (const arrow of step.arrows ?? []) {
        if (!SQUARE_RE.test(arrow.from) || !SQUARE_RE.test(arrow.to)) {
          issues.push(`#${lesson.order} ${lesson.id}: invalid step arrow ${arrow.from}->${arrow.to}`);
        }
      }

      const combinedCopy = `${lesson.introText} ${step.prompt} ${step.hint} ${step.successText}`;
      if (/12 bài/i.test(combinedCopy)) {
        issues.push(`#${lesson.order} ${lesson.id}: copy still mentions "12 bài"`);
      }
      if (/(Đợi đã|À a1-a8|nhầm)/i.test(combinedCopy)) {
        issues.push(`#${lesson.order} ${lesson.id}: draft meta-comment found in copy`);
      }
    }
  }

  assert.equal(issues.length, 0, `Lesson validation issues (${issues.length}):\n${issues.join('\n')}`);
});
