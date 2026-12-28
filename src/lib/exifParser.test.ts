import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectBinaryMetadata } from './exifParser';

test('detects JPEG EXIF APP1 and GPS marker bytes', () => {
  // Minimal synthetic JPEG header: SOI + APP1 ("Exif\0\0" + GPS tag 0x8825) + SOS
  const payload = [
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif\0\0"
    0x49, 0x49, 0x2a, 0x00,
    0x88, 0x25, // GPS IFD tag
  ];
  const segLen = payload.length + 2;
  const bytes = new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe1, (segLen >> 8) & 0xff, segLen & 0xff,
    ...payload,
    0xff, 0xda, // SOS
  ]);
  const report = inspectBinaryMetadata(bytes, 'image/jpeg');
  assert.equal(report.hasMetadata, true);
  assert.ok(report.segments.includes('EXIF / Camera'));
  assert.ok(report.segments.includes('GPS Tag'));
  assert.ok(report.estimatedBytes > 0);
});

test('detects PNG eXIf and tEXt chunks', () => {
  const chunk = (type: string, data: number[]) => {
    const len = data.length;
    return [
      (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff,
      ...type.split('').map((c) => c.charCodeAt(0)),
      ...data,
      0x00, 0x00, 0x00, 0x00, // dummy CRC
    ];
  };
  const bytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk('tEXt', [0x41, 0x75, 0x74, 0x68, 0x6f, 0x72]),
    ...chunk('eXIf', [0x49, 0x49, 0x2a, 0x00]),
    ...chunk('IEND', []),
  ]);
  const report = inspectBinaryMetadata(bytes, 'image/png');
  assert.equal(report.hasMetadata, true);
  assert.ok(report.segments.includes('Text Metadata'));
  assert.ok(report.segments.includes('EXIF'));
});

test('reports clean JPEG with no metadata segments', () => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x00]);
  const report = inspectBinaryMetadata(bytes, 'image/jpeg');
  assert.equal(report.hasMetadata, false);
  assert.equal(report.segments.length, 0);
});
