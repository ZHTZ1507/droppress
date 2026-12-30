import assert from 'node:assert/strict';
import test from 'node:test';
import { previewBatchRename } from './vaultRename';

test('applies pattern numbering, prefix, suffix, slugify, and date while keeping extensions', () => {
  const input = [
    { id: '1', name: 'Hero Shot 01.PNG' },
    { id: '2', name: 'Product Cutout.webp' },
  ];

  const numbered = previewBatchRename(input, {
    pattern: 'asset-{001}',
    slugify: true,
    appendDate: true,
    dateStr: '2026-12-29',
  });

  assert.equal(numbered[0].nextName, 'asset-001-2026-12-29.PNG');
  assert.equal(numbered[1].nextName, 'asset-002-2026-12-29.webp');

  const prefixed = previewBatchRename(input, {
    prefix: 'web-',
    suffix: '-final',
    slugify: true,
  });
  assert.equal(prefixed[0].nextName, 'web-hero-shot-01-final.PNG');
  assert.equal(prefixed[1].nextName, 'web-product-cutout-final.webp');
});
