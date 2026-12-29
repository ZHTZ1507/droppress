import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectBinaryMetadata } from './exifParser';
import { injectSimulatedExifIntoJpeg } from './jpegExif';

test('injectSimulatedExifIntoJpeg adds detectable EXIF and GPS tags to a JPEG', () => {
  // Minimal valid JPEG skeleton: SOI + SOS + EOI
  const bareJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02, 0xff, 0xd9]);
  assert.equal(inspectBinaryMetadata(bareJpeg, 'image/jpeg').hasMetadata, false);

  const tagged = injectSimulatedExifIntoJpeg(bareJpeg);
  assert.equal(tagged[0], 0xff);
  assert.equal(tagged[1], 0xd8);
  assert.equal(tagged[2], 0xff);
  assert.equal(tagged[3], 0xe1); // APP1
  assert.ok(tagged.length > bareJpeg.length);

  const report = inspectBinaryMetadata(tagged, 'image/jpeg');
  assert.equal(report.hasMetadata, true);
  assert.ok(report.segments.includes('EXIF / Camera'));
  assert.ok(report.segments.includes('GPS Tag'));
  assert.ok(report.estimatedBytes > 0);
});

test('injectSimulatedExifIntoJpeg leaves non-JPEG bytes untouched', () => {
  const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const out = injectSimulatedExifIntoJpeg(pngHeader);
  assert.deepEqual(out, pngHeader);
});
