import assert from 'node:assert/strict';
import test from 'node:test';
import { computeSavings, detectFileKind, formatBytes, formatDuration, swapExtension } from './format';

test('formats bytes cleanly across units', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.50 KB');
  assert.equal(formatBytes(24.8 * 1024 * 1024), '24.8 MB');
});

test('computes before/after savings badge text', () => {
  const s = computeSavings(24.8 * 1024 * 1024, 7.9 * 1024 * 1024);
  assert.equal(s.isSmaller, true);
  assert.equal(s.percentSaved, 68);
  assert.equal(s.label, '24.8 MB → 7.90 MB (-68%)');
});

test('detects image, pdf, video, gif, and unsupported kinds', () => {
  assert.equal(detectFileKind({ type: 'image/webp', name: 'shot.webp' }), 'image');
  assert.equal(detectFileKind({ type: 'image/gif', name: 'cat.gif' }), 'gif');
  assert.equal(detectFileKind({ type: 'application/pdf', name: 'doc.pdf' }), 'pdf');
  assert.equal(detectFileKind({ type: 'video/mp4', name: 'clip.mp4' }), 'video');
  assert.equal(detectFileKind({ type: 'application/zip', name: 'archive.zip' }), 'unsupported');
});

test('formats video durations and swaps extensions', () => {
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(3661), '1:01:01');
  assert.equal(swapExtension('holiday.photo.PNG', 'webp'), 'holiday.photo.webp');
  assert.equal(swapExtension('clip.mp4', 'webm', '-10mb'), 'clip-10mb.webm');
});
