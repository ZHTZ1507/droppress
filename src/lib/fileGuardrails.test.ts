import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LARGE_FILE_WARNING_BYTES,
  detectLargeFiles,
  isShortcutsCheatSheetKey,
} from './fileGuardrails';

test('detectLargeFiles ignores files at or below 250 MB threshold', () => {
  const report = detectLargeFiles([
    { name: 'photo.jpg', size: 4 * 1024 * 1024 },
    { name: 'exact-limit.mp4', size: LARGE_FILE_WARNING_BYTES },
  ]);
  assert.equal(report.count, 0);
  assert.equal(report.maxFile, null);
  assert.equal(report.totalLargeBytes, 0);
  assert.deepEqual(report.names, []);
});

test('detectLargeFiles flags oversized files and picks the largest entry', () => {
  const report = detectLargeFiles([
    { name: 'small.png', size: 1024 },
    { name: 'clip-a.mp4', size: 280 * 1024 * 1024 },
    { name: 'raw-4k.mov', size: 512 * 1024 * 1024 },
  ]);
  assert.equal(report.count, 2);
  assert.equal(report.maxFile?.name, 'raw-4k.mov');
  assert.equal(report.totalLargeBytes, (280 + 512) * 1024 * 1024);
  assert.deepEqual(report.names, ['clip-a.mp4', 'raw-4k.mov']);
});

test('detectLargeFiles ignores non-finite sizes safely', () => {
  const report = detectLargeFiles([{ name: 'bad.bin', size: Number.NaN }]);
  assert.equal(report.count, 0);
});

test('isShortcutsCheatSheetKey matches bare ? and ignores typing/modifiers', () => {
  assert.equal(isShortcutsCheatSheetKey({ key: '?' }), true);
  assert.equal(isShortcutsCheatSheetKey({ key: '?', isTyping: true }), false);
  assert.equal(isShortcutsCheatSheetKey({ key: '?', ctrlKey: true }), false);
  assert.equal(isShortcutsCheatSheetKey({ key: '?', metaKey: true }), false);
  assert.equal(isShortcutsCheatSheetKey({ key: '?', altKey: true }), false);
  assert.equal(isShortcutsCheatSheetKey({ key: '/' }), false);
});
