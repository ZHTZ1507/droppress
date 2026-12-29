import assert from 'node:assert/strict';
import test from 'node:test';
import {
  classifyVaultKind,
  computeSavingsPercent,
  computeVaultStats,
  deduplicateZipFilename,
  filterVaultRecords,
  findCounterpartEntry,
  sanitizeVaultFilename,
  type VaultRecordMetadata,
} from './vaultModel';

const SAMPLE_RECORDS: VaultRecordMetadata[] = [
  {
    id: 'orig-1',
    name: 'holiday-photo.png',
    mimeType: 'image/png',
    size: 2_400_000,
    role: 'original',
    kind: 'image',
    toolUsed: 'Dropzone',
    createdAt: 1000,
    updatedAt: 1000,
  },
  {
    id: 'enh-1',
    name: 'holiday-photo.webp',
    mimeType: 'image/webp',
    size: 480_000,
    originalSize: 2_400_000,
    percentSaved: 80,
    role: 'enhanced',
    kind: 'image',
    toolUsed: 'Media Optimizer',
    pairedOriginalId: 'orig-1',
    createdAt: 2000,
    updatedAt: 2000,
  },
  {
    id: 'enh-2',
    name: 'clip-discord.webm',
    mimeType: 'video/webm',
    size: 9_200_000,
    originalSize: 48_000_000,
    percentSaved: 81,
    role: 'enhanced',
    kind: 'video',
    toolUsed: 'Video Shrinker',
    createdAt: 3000,
    updatedAt: 3000,
  },
  {
    id: 'orig-2',
    name: 'agreement.pdf',
    mimeType: 'application/pdf',
    size: 620_000,
    role: 'original',
    kind: 'pdf',
    toolUsed: 'PDF Toolkit',
    createdAt: 4000,
    updatedAt: 4000,
  },
];

test('classifyVaultKind accurately categorizes media, pdf, code, and text files', () => {
  assert.equal(classifyVaultKind('image/webp', 'photo.webp'), 'image');
  assert.equal(classifyVaultKind('video/mp4', 'clip.mp4'), 'video');
  assert.equal(classifyVaultKind('application/pdf', 'doc.pdf'), 'pdf');
  assert.equal(classifyVaultKind('audio/wav', 'voice.wav'), 'audio');
  assert.equal(classifyVaultKind('application/json', 'config.json'), 'code');
  assert.equal(classifyVaultKind('text/plain', 'notes.txt'), 'text');
  assert.equal(classifyVaultKind('application/zip', 'bundle.zip'), 'archive');
});

test('filterVaultRecords filters by role, kind, and search query', () => {
  assert.equal(filterVaultRecords(SAMPLE_RECORDS, 'all').length, 4);
  assert.equal(filterVaultRecords(SAMPLE_RECORDS, 'enhanced').length, 2);
  assert.equal(filterVaultRecords(SAMPLE_RECORDS, 'originals').length, 2);
  assert.equal(filterVaultRecords(SAMPLE_RECORDS, 'images').length, 2);
  assert.equal(filterVaultRecords(SAMPLE_RECORDS, 'videos').length, 1);
  assert.equal(filterVaultRecords(SAMPLE_RECORDS, 'pdfs').length, 1);
  assert.equal(filterVaultRecords(SAMPLE_RECORDS, 'all', 'discord').length, 1);
});

test('computeVaultStats aggregates byte usage, role counts, and total saved bytes', () => {
  const stats = computeVaultStats(SAMPLE_RECORDS);
  assert.equal(stats.totalCount, 4);
  assert.equal(stats.enhancedCount, 2);
  assert.equal(stats.originalCount, 2);
  assert.equal(stats.totalBytes, 2_400_000 + 480_000 + 9_200_000 + 620_000);
  assert.equal(stats.totalSavedBytes, 1_920_000 + 38_800_000);
});

test('computeSavingsPercent, sanitizeVaultFilename, deduplicateZipFilename, and pairing behave safely', () => {
  assert.equal(computeSavingsPercent(1000, 200), 80);
  assert.equal(computeSavingsPercent(1000, 1200), undefined);
  assert.equal(sanitizeVaultFilename('  bad/name:file?.png  '), 'bad-name-file-.png');
  assert.equal(sanitizeVaultFilename('   ', 'fallback.txt'), 'fallback.txt');

  const used = new Set<string>();
  assert.equal(deduplicateZipFilename('a.png', used), 'a.png');
  assert.equal(deduplicateZipFilename('a.png', used), 'a-2.png');

  assert.equal(findCounterpartEntry(SAMPLE_RECORDS[1], SAMPLE_RECORDS)?.id, 'orig-1');
  assert.equal(findCounterpartEntry(SAMPLE_RECORDS[0], SAMPLE_RECORDS)?.id, 'enh-1');
});
