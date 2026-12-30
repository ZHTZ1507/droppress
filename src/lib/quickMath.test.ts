import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateQuickExpression, evaluateScratchpadLines } from './quickMath.ts';

test('evaluateQuickExpression handles standard arithmetic and precedence', () => {
  const r1 = evaluateQuickExpression('1920 * 0.75');
  assert.equal(r1.ok, true);
  if (r1.ok) assert.equal(r1.formatted, '1440');

  const r2 = evaluateQuickExpression('(1080 + 120) / 3 + 2^3');
  assert.equal(r2.ok, true);
  if (r2.ok) assert.equal(r2.formatted, '408');

  const r3 = evaluateQuickExpression('sqrt(144) + abs(-8)');
  assert.equal(r3.ok, true);
  if (r3.ok) assert.equal(r3.formatted, '20');
});

test('evaluateQuickExpression ignores bare numbers and rejects invalid/unsafe input', () => {
  assert.equal(evaluateQuickExpression('2026').ok, false);
  assert.equal(evaluateQuickExpression('10 / 0').ok, false);
  assert.equal(evaluateQuickExpression('window.alert(1)').ok, false);
});

test('evaluateScratchpadLines supports labeled notes and inline equations', () => {
  const results = evaluateScratchpadLines(
    'Project notes\nCanvas width: 1920 * 0.75\nAspect: 16 / 9\nMeeting at 4pm'
  );
  assert.equal(results.length, 2);
  assert.equal(results[0].lineNumber, 2);
  assert.equal(results[0].formatted, '1440');
  assert.equal(results[1].lineNumber, 3);
  assert.equal(results[1].formatted, '1.777778');
});
