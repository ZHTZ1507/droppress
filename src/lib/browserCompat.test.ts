import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  getAudioContextCtor,
  safeClone,
  supportsClipboardWrite,
  supportsEyeDropper,
  supportsMediaRecorder,
  supportsOffscreenCanvas,
  supportsWebGpu,
} from './browserCompat';

test('safeClone deep-clones nested objects with and without structuredClone', () => {
  const original = { name: 'DropPress', nested: { items: [1, 2, 3], ok: true } };
  const cloned = safeClone(original);
  assert.deepEqual(cloned, original);
  cloned.nested.items.push(4);
  assert.equal(original.nested.items.length, 3);

  const saved = (globalThis as { structuredClone?: unknown }).structuredClone;
  try {
    (globalThis as { structuredClone?: unknown }).structuredClone = undefined;
    const fallback = safeClone(original);
    assert.deepEqual(fallback, original);
    fallback.nested.ok = false;
    assert.equal(original.nested.ok, true);
  } finally {
    (globalThis as { structuredClone?: unknown }).structuredClone = saved;
  }
});

test('browser capability guards return booleans cleanly in non-browser runtimes', () => {
  assert.equal(getAudioContextCtor(), null);
  assert.equal(typeof supportsWebGpu(), 'boolean');
  assert.equal(typeof supportsOffscreenCanvas(), 'boolean');
  assert.equal(typeof supportsEyeDropper(), 'boolean');
  assert.equal(typeof supportsMediaRecorder(), 'boolean');
  assert.equal(typeof supportsClipboardWrite(), 'boolean');
});
