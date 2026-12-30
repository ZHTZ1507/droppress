import assert from 'node:assert/strict';
import test from 'node:test';
import {
  accumulateRetentionStats,
  isCelebrationSavings,
  loadRetentionStats,
  loadSoundEnabled,
  saveRetentionStats,
  saveSoundEnabled,
  togglePinnedTool,
} from './retentionStats';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    key(i: number) {
      return Array.from(map.keys())[i] ?? null;
    },
    removeItem(k: string) {
      map.delete(k);
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
  };
}

test('accumulates bytes saved and file counts accurately', () => {
  const storage = createMemoryStorage();
  let stats = loadRetentionStats(storage);
  assert.deepEqual(stats, { bytesSaved: 0, filesProcessed: 0 });

  stats = accumulateRetentionStats(stats, 10_000_000, 3_500_000, 1);
  stats = accumulateRetentionStats(stats, 2_000_000, 2_500_000, 2); // never negative saved
  saveRetentionStats(stats, storage);

  assert.deepEqual(loadRetentionStats(storage), {
    bytesSaved: 6_500_000,
    filesProcessed: 3,
  });
});

test('detects >40% savings celebration threshold', () => {
  assert.equal(isCelebrationSavings(1000, 599), true);
  assert.equal(isCelebrationSavings(1000, 600), false);
  assert.equal(isCelebrationSavings(0, 0), false);
});

test('toggles pinned tools up to max 4 and defaults sound to muted', () => {
  const storage = createMemoryStorage();
  assert.equal(loadSoundEnabled(storage), false);
  saveSoundEnabled(true, storage);
  assert.equal(loadSoundEnabled(storage), true);

  let pins = togglePinnedTool([], 'video');
  pins = togglePinnedTool(pins, 'pdf');
  pins = togglePinnedTool(pins, 'photo');
  pins = togglePinnedTool(pins, 'studio3d');
  pins = togglePinnedTool(pins, 'code'); // evicts oldest ('video')
  assert.deepEqual(pins, ['pdf', 'photo', 'studio3d', 'code']);

  pins = togglePinnedTool(pins, 'photo'); // unpin
  assert.deepEqual(pins, ['pdf', 'studio3d', 'code']);
});
