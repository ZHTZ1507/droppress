import assert from 'node:assert/strict';
import test from 'node:test';
import { generateStrongPassword, generateUuidV4, md5Hex, sha256Hex } from './hashUtils';

test('computes exact RFC SHA-256 and MD5 vectors for "hello"', async () => {
  const buf = new TextEncoder().encode('hello').buffer;
  const sha = await sha256Hex(buf);
  const md5 = md5Hex(buf);
  assert.equal(sha, '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
  assert.equal(md5, '5d41402abc4b2a76b9719d911017c592');
});

test('generates password of requested length and valid UUID v4', () => {
  const pw = generateStrongPassword({ length: 24, upper: true, lower: true, digits: true, symbols: true });
  assert.equal(pw.length, 24);
  const id = generateUuidV4();
  assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
});
