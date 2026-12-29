import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSideBySideDiff } from './diffEngine.ts';

test('buildSideBySideDiff reports unchanged lines when inputs match', () => {
  const res = buildSideBySideDiff('alpha\nbeta\n', 'alpha\nbeta\n');
  assert.equal(res.addedCount, 0);
  assert.equal(res.removedCount, 0);
  assert.equal(res.unchangedCount, 2);
  assert.equal(res.rows[0].kind, 'equal');
});

test('buildSideBySideDiff aligns removed+added pairs as modify rows', () => {
  const res = buildSideBySideDiff('line1\nold\nline3\n', 'line1\nnew\nextra\nline3\n');
  assert.equal(res.unchangedCount, 2);
  assert.equal(res.removedCount, 1);
  assert.equal(res.addedCount, 2);
  assert.equal(res.rows[1].kind, 'modify');
  assert.equal(res.rows[1].leftText, 'old');
  assert.equal(res.rows[1].rightText, 'new');
  assert.equal(res.rows[2].kind, 'add');
});
