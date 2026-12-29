import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSelfContainedHtmlBundle,
  decodeShortLinkToken,
  encodeShortLinkToken,
  normalizeTargetUrl,
} from './linkCodec';

test('normalizes URLs and blocks unsafe non-http protocols', () => {
  assert.equal(normalizeTargetUrl('example.com/docs'), 'https://example.com/docs');
  assert.equal(normalizeTargetUrl('http://localhost:3000/test'), 'http://localhost:3000/test');
  assert.equal(normalizeTargetUrl('javascript:alert(1)'), null);
});

test('encodes and decodes compact Base64URL short link tokens cleanly', () => {
  const token = encodeShortLinkToken({
    id: 'Ab12Cd',
    url: 'https://droppress.local/guide?ref=test',
    label: 'Launch Guide',
    createdAt: 1700000000,
  });
  const decoded = decodeShortLinkToken(`#r=${token}`);
  assert.ok(decoded);
  assert.equal(decoded.id, 'Ab12Cd');
  assert.equal(decoded.url, 'https://droppress.local/guide?ref=test');
  assert.equal(decoded.label, 'Launch Guide');
  assert.equal(decodeShortLinkToken('not-valid-token'), null);
});

test('builds escaped self-contained offline HTML bundle with Data-URI embeds', () => {
  const html = buildSelfContainedHtmlBundle('Press <Kit>', [
    {
      name: 'hero"pic.png',
      mimeType: 'image/png',
      size: 2048,
      dataUrl: 'data:image/png;base64,AAAA',
    },
  ]);
  assert.ok(html.includes('Press &lt;Kit&gt;'));
  assert.ok(html.includes('download="hero&quot;pic.png"'));
  assert.ok(html.includes('data:image/png;base64,AAAA'));
});
