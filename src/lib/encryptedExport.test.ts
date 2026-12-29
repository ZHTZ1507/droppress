import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildEncryptedHtmlViewer,
  decryptPayloadWithPassword,
  encryptBytesWithPassword,
  escapeHtmlText,
} from './encryptedExport.ts';

test('escapeHtmlText escapes dangerous HTML characters', () => {
  assert.equal(escapeHtmlText('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
});

test('encryptBytesWithPassword round-trips accurately and rejects wrong password', async () => {
  const sample = new TextEncoder().encode('%PDF-1.7 test content');
  const payload = await encryptBytesWithPassword(sample, 'secret-1234', 'invoice.pdf');
  assert.equal(payload.filename, 'invoice.pdf');
  assert.ok(payload.cipherB64.length > 0);

  const decrypted = await decryptPayloadWithPassword(payload, 'secret-1234');
  assert.deepEqual(decrypted, sample);

  await assert.rejects(() => decryptPayloadWithPassword(payload, 'wrong-pass'));
});

test('buildEncryptedHtmlViewer produces self-contained decryptable HTML', async () => {
  const payload = await encryptBytesWithPassword(new Uint8Array([1, 2, 3, 4]), 'pass99', 'a<b>.pdf');
  const html = buildEncryptedHtmlViewer(payload);
  assert.ok(html.includes('a&lt;b&gt;.pdf'));
  assert.ok(html.includes('AES-GCM'));
  assert.ok(html.includes('<!doctype html>'));
});
