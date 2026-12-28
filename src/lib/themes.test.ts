import assert from 'node:assert/strict';
import test from 'node:test';
import { autoRepairJson } from './codeEngine.ts';
import { BROKEN_JSON_SAMPLE } from './sampleFiles.ts';
import { getThemeMeta, isThemeId, THEMES } from './themes.ts';

test('defines all 5 requested studio themes with unique ids and modes', () => {
  const ids = THEMES.map((t) => t.id);
  assert.deepEqual(ids, ['obsidian', 'cyber', 'emerald', 'amber', 'daylight']);
  assert.equal(getThemeMeta('obsidian').canvasBg, '#090D16');
  assert.equal(getThemeMeta('cyber').canvasBg, '#0A0614');
  assert.equal(getThemeMeta('emerald').canvasBg, '#05110D');
  assert.equal(getThemeMeta('amber').canvasBg, '#120D08');
  assert.equal(getThemeMeta('daylight').mode, 'light');
  assert.equal(isThemeId('cyber'), true);
  assert.equal(isThemeId('unknown'), false);
});

test('BROKEN_JSON_SAMPLE repairs cleanly with autoRepairJson', () => {
  const fixed = autoRepairJson(BROKEN_JSON_SAMPLE);
  const parsed = JSON.parse(fixed);
  assert.equal(parsed.app, 'DropPress Studio');
  assert.equal(parsed.mode, 'offline');
  assert.equal(parsed.themes.length, 5);
  assert.equal(parsed.maxUploadMb, 0);
});
