import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyPipelineSource, getPipelineTargets } from './pipelineRouter';

test('classifies output types and excludes active studio from pipeline targets', () => {
  assert.equal(classifyPipelineSource({ name: 'cutout.png', mimeType: 'image/png' }), 'image');
  const fromMedia = getPipelineTargets({ name: 'cutout.png', mimeType: 'image/png' }, 'media');
  assert.equal(fromMedia.some((t) => t.tool === 'media'), false);
  assert.ok(fromMedia.some((t) => t.tool === 'photo'));
  assert.ok(fromMedia.some((t) => t.tool === 'studio3d'));
  assert.ok(fromMedia.some((t) => t.action === 'ocr-text'));

  const fromVideo = getPipelineTargets({ name: 'clip.webm', mimeType: 'video/webm' }, 'video');
  assert.deepEqual(fromVideo, [{ tool: 'media', action: 'route' }]);
});
