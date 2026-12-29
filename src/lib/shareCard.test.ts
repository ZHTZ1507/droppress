import assert from 'node:assert/strict';
import test from 'node:test';
import { QUICK_RECIPES, formatSavingsHeadline } from './shareCard.ts';

test('QUICK_RECIPES defines all 4 one-click multi-step workflows', () => {
  assert.equal(QUICK_RECIPES.length, 4);
  assert.deepEqual(
    QUICK_RECIPES.map((r) => r.id),
    ['discord-clean', 'social-photo', 'safe-pdf', 'webp-favicon']
  );
});

test('formatSavingsHeadline builds accurate percentage and share URL copy', () => {
  const info = formatSavingsHeadline(48 * 1024 * 1024, 9 * 1024 * 1024);
  assert.equal(info.pct, 81);
  assert.match(info.shareText, /48.*MB/);
  assert.match(info.shareText, /9.*MB/);
  assert.match(info.shareText, /droppress\.vercel\.app/);
});

test('formatSavingsHeadline handles zero input safely', () => {
  const info = formatSavingsHeadline(0, 0);
  assert.equal(info.pct, 0);
});
