import assert from 'node:assert/strict';
import test from 'node:test';
import { formatBytes } from './format';
import {
  classifyFileDestination,
  formatSavedBanner,
  routeDroppedFiles,
} from './smartRouter';

test('classifyFileDestination detects all supported file categories accurately', () => {
  assert.equal(classifyFileDestination({ name: 'vacation.png', type: 'image/png' }), 'image');
  assert.equal(classifyFileDestination({ name: 'avatar.WEBP', type: '' }), 'image');
  assert.equal(classifyFileDestination({ name: 'anim.gif', type: 'image/gif' }), 'gif');
  assert.equal(classifyFileDestination({ name: 'clip.mp4', type: 'video/mp4' }), 'video');
  assert.equal(classifyFileDestination({ name: 'screen.mov', type: '' }), 'video');
  assert.equal(classifyFileDestination({ name: 'contract.pdf', type: 'application/pdf' }), 'pdf');
  assert.equal(classifyFileDestination({ name: 'voice.mp3', type: 'audio/mpeg' }), 'audio');
  assert.equal(classifyFileDestination({ name: 'track.wav', type: '' }), 'audio');
  assert.equal(classifyFileDestination({ name: 'config.json', type: 'application/json' }), 'code');
  assert.equal(classifyFileDestination({ name: 'metrics.csv', type: '' }), 'code');
  assert.equal(classifyFileDestination({ name: 'notes.txt', type: 'text/plain' }), 'text');
  assert.equal(classifyFileDestination({ name: 'readme.md', type: '' }), 'text');
  assert.equal(classifyFileDestination({ name: 'installer.exe', type: '' }), 'unsupported');
});

test('routeDroppedFiles opens the matching tool for single drops and merges multi-PDF drops', () => {
  assert.deepEqual(routeDroppedFiles([{ name: 'photo.jpg', type: 'image/jpeg' }]), {
    targetTool: 'media',
    inspectorTab: 'image',
    kindSummary: 'image',
  });

  assert.deepEqual(routeDroppedFiles([{ name: 'gameplay.mp4', type: 'video/mp4' }]), {
    targetTool: 'video',
    kindSummary: 'video',
  });

  assert.deepEqual(routeDroppedFiles([{ name: 'invoice.pdf', type: 'application/pdf' }]), {
    targetTool: 'pdf',
    pdfSubMode: 'editor',
    kindSummary: 'pdf',
  });

  assert.deepEqual(
    routeDroppedFiles([
      { name: 'part1.pdf', type: 'application/pdf' },
      { name: 'part2.pdf', type: 'application/pdf' },
    ]),
    {
      targetTool: 'pdf',
      pdfSubMode: 'merge',
      kindSummary: 'pdf',
    }
  );

  assert.deepEqual(routeDroppedFiles([{ name: 'data.json', type: 'application/json' }]), {
    targetTool: 'code',
    kindSummary: 'code',
  });

  assert.deepEqual(routeDroppedFiles([{ name: 'draft.txt', type: 'text/plain' }]), {
    targetTool: 'text',
    kindSummary: 'text',
  });

  assert.deepEqual(routeDroppedFiles([{ name: 'meeting.wav', type: 'audio/wav' }]), {
    targetTool: 'audio',
    kindSummary: 'audio',
  });
});

test('formatSavedBanner formats before, after, and percentage smaller cleanly', () => {
  const banner = formatSavedBanner(
    42 * 1024 * 1024,
    8.9 * 1024 * 1024,
    'Saved! Reduced from {before} → {after} ({pct}% smaller)',
    formatBytes
  );
  assert.equal(banner.pctSmaller, 79);
  assert.ok(banner.text.includes('42.0 MB'));
  assert.ok(banner.text.includes('8.90 MB'));
  assert.ok(banner.text.includes('79%'));

  const zeroGuard = formatSavedBanner(
    0,
    500,
    'Saved! Reduced from {before} → {after} ({pct}% smaller)',
    formatBytes
  );
  assert.equal(zeroGuard.pctSmaller, 0);
});
