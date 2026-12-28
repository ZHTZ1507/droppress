import assert from 'node:assert/strict';
import test from 'node:test';
import { wrapPngAsIco } from './icoEncoder';

test('wraps PNG bytes inside valid ICONDIR + ICONDIRENTRY header', () => {
  const fakePng = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
  const ico = wrapPngAsIco(fakePng, 128);
  const view = new DataView(ico.buffer);
  assert.equal(ico.byteLength, 22 + fakePng.byteLength);
  assert.equal(view.getUint16(0, true), 0); // reserved
  assert.equal(view.getUint16(2, true), 1); // icon type
  assert.equal(view.getUint16(4, true), 1); // image count
  assert.equal(view.getUint8(6), 128); // width
  assert.equal(view.getUint8(7), 128); // height
  assert.equal(view.getUint32(14, true), fakePng.byteLength);
  assert.equal(view.getUint32(18, true), 22);
});

test('encodes 256px ICO dimension byte as 0 per spec', () => {
  const ico = wrapPngAsIco(new Uint8Array([1, 2, 3]), 256);
  assert.equal(ico[6], 0);
  assert.equal(ico[7], 0);
});
