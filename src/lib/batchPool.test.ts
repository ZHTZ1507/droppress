import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getEngineCopy,
  IMAGE_TARGET_PRESETS,
  parseCustomTargetMb,
  resolveBatchConcurrency,
  runWithConcurrency,
} from './batchPool';

test('resolveBatchConcurrency returns 1 for iOS and mobile devices', () => {
  assert.equal(
    resolveBatchConcurrency('Mozilla/5.0 (iPhone; CPU iPhone OS 14_6 like Mac OS X)', 5, 390, 6),
    1
  );
  assert.equal(
    resolveBatchConcurrency('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15)', 5, 1024, 8),
    1
  );
  assert.equal(
    resolveBatchConcurrency('Mozilla/5.0 (Linux; Android 12; Pixel 6)', 5, 412, 8),
    1
  );
  assert.equal(resolveBatchConcurrency('Mozilla/5.0 (X11; Linux x86_64)', 0, 600, 8), 1);
});

test('resolveBatchConcurrency returns 2-3 on desktop based on core count', () => {
  assert.equal(resolveBatchConcurrency('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 0, 1440, 4), 2);
  assert.equal(resolveBatchConcurrency('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)', 0, 1440, 10), 3);
});

test('parseCustomTargetMb converts KB and MB cleanly and rejects invalid inputs', () => {
  assert.equal(parseCustomTargetMb('500', 'kb'), 0.488);
  assert.equal(parseCustomTargetMb('9.5', 'mb'), 9.5);
  assert.equal(parseCustomTargetMb('0', 'mb'), null);
  assert.equal(parseCustomTargetMb('-4', 'kb'), null);
  assert.equal(parseCustomTargetMb('abc', 'mb'), null);
});

test('runWithConcurrency caps parallel execution and respects AbortSignal', async () => {
  let active = 0;
  let peak = 0;
  const done: number[] = [];

  await runWithConcurrency([1, 2, 3, 4, 5, 6], 2, async (n) => {
    active++;
    peak = Math.max(peak, active);
    await new Promise((r) => setTimeout(r, 15));
    done.push(n);
    active--;
  });

  assert.equal(peak, 2);
  assert.equal(done.length, 6);

  const ac = new AbortController();
  const seen: number[] = [];
  await runWithConcurrency(
    [1, 2, 3, 4],
    1,
    async (n) => {
      seen.push(n);
      if (n === 1) ac.abort();
    },
    ac.signal
  );
  assert.deepEqual(seen, [1]);
});

test('IMAGE_TARGET_PRESETS and localized engine copy cover all 8 locales', () => {
  assert.equal(IMAGE_TARGET_PRESETS.length, 3);
  for (const locale of ['en', 'tl', 'zh', 'es', 'ja', 'ko', 'fr', 'de'] as const) {
    const copy = getEngineCopy(locale);
    assert.ok(copy.offlineReadyToast.length > 5);
    assert.ok(copy.processingOf(2, 8).includes('2'));
    assert.ok(copy.processingOf(2, 8).includes('8'));
    assert.ok(copy.downloadAllZip(4).includes('4'));
    if (locale !== 'en') {
      assert.notEqual(copy.offlineReadyToast, getEngineCopy('en').offlineReadyToast);
    }
  }
});
