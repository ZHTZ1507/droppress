import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildConceptImagePrompt,
  CLOUD_3D_SPACES,
  CLOUD_TEXT_TO_IMAGE_SPACES,
  extractImageUrl,
  extractModelUrl,
} from './aiCloud3dBridge';
import { parsePromptToBlueprint } from './proceduralAssembler';

test('CLOUD_3D_SPACES configures TripoSR -> TRELLIS -> Hunyuan3D-2 failover chain', () => {
  const ids = CLOUD_3D_SPACES.map((s) => s.spaceId);
  assert.deepEqual(ids, [
    'stabilityai/TripoSR',
    'JeffreyXiang/TRELLIS',
    'Tencent/Hunyuan3D-2',
  ]);
});

test('CLOUD_TEXT_TO_IMAGE_SPACES configures FLUX.1-schnell -> SDXL-Turbo failover chain', () => {
  const ids = CLOUD_TEXT_TO_IMAGE_SPACES.map((s) => s.spaceId);
  assert.deepEqual(ids, [
    'black-forest-labs/FLUX.1-schnell',
    'stabilityai/sdxl-turbo',
  ]);
});

test('buildConceptImagePrompt appends clean white studio product backdrop instructions', () => {
  const wrapped = buildConceptImagePrompt('cyberpunk stealth drone');
  assert.match(wrapped, /cyberpunk stealth drone/i);
  assert.match(wrapped, /white background/i);
  assert.match(wrapped, /studio product shot/i);

  const alreadyStyled = 'red sports car, studio product shot, white background';
  assert.equal(buildConceptImagePrompt(alreadyStyled), alreadyStyled);
});

test('extractModelUrl extracts .glb and .obj URLs from nested Gradio payloads', () => {
  assert.equal(
    extractModelUrl(['https://hf.space/out/mesh.glb?download=1']),
    'https://hf.space/out/mesh.glb?download=1'
  );
  assert.equal(
    extractModelUrl({ model: { url: 'https://hf.space/file/result.obj', orig_name: 'result.obj' } }),
    'https://hf.space/file/result.obj'
  );
  assert.equal(
    extractModelUrl({ url: 'https://hf.space/file/preview.png', orig_name: 'preview.png' }),
    null
  );
  assert.equal(extractModelUrl(null), null);
});

test('extractImageUrl extracts generated image URLs from FLUX / SDXL payloads', () => {
  assert.equal(
    extractImageUrl([{ url: 'https://hf.space/gradio_api/file=concept.webp' }, 12345]),
    'https://hf.space/gradio_api/file=concept.webp'
  );
  assert.equal(
    extractImageUrl({ image: { value: 'data:image/png;base64,iVBORw0KGgo=' } }),
    'data:image/png;base64,iVBORw0KGgo='
  );
  assert.equal(extractImageUrl(undefined), null);
});

test('parsePromptToBlueprint recognizes drone, helmet, sword, car, robot, rocket, and crystal', () => {
  assert.equal(parsePromptToBlueprint('cyberpunk stealth drone').kind, 'drone');
  assert.equal(parsePromptToBlueprint('sci-fi visor helmet').kind, 'helmet');
  assert.equal(parsePromptToBlueprint('neon sword').kind, 'sword');
  assert.equal(parsePromptToBlueprint('red sports car').kind, 'car');
  assert.equal(parsePromptToBlueprint('mecha robot').kind, 'robot');
  assert.equal(parsePromptToBlueprint('chrome rocket').kind, 'jet');
  assert.equal(parsePromptToBlueprint('emerald crystal').kind, 'crystal');
});
