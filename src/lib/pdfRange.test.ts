import assert from 'node:assert/strict';
import test from 'node:test';
import { parsePageRange } from './pdfRange';

test('parses mixed ranges and single pages sorted and deduplicated', () => {
  assert.deepEqual(parsePageRange('1-3, 5, 2-4', 10), [0, 1, 2, 3, 4]);
});

test('clamps upper range bound to maxPages', () => {
  assert.deepEqual(parsePageRange('3-99', 5), [2, 3, 4]);
});

test('returns all pages when empty', () => {
  assert.deepEqual(parsePageRange('', 4), [0, 1, 2, 3]);
});

test('throws on invalid range syntax or out of bounds single page', () => {
  assert.throws(() => parsePageRange('4-2', 10), /Invalid page range/);
  assert.throws(() => parsePageRange('12', 5), /out of bounds/);
  assert.throws(() => parsePageRange('abc', 5), /Unrecognized/);
});
