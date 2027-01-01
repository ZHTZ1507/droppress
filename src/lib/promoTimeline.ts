export const PROMO_WIDTH = 1080;
export const PROMO_HEIGHT = 1920;
export const PROMO_FPS = 60;
export const PROMO_DURATION_SEC = 150.0; // Exact 10x upgrade (2:30 VFX Director's Cut)
export const PROMO_BITRATE_BPS = 8_000_000;
export const PROMO_FILENAME = 'droppress-vfx-promo-9x16.webm';

export type PromoPresetId = 'full-150' | 'reel-60' | 'short-30';

export interface PromoDurationPreset {
  id: PromoPresetId;
  label: string;
  durationSec: number;
  timeScale: number; // Maps export clock -> 150s cinematic timeline
  badge: string;
}

export const PROMO_DURATION_PRESETS: readonly PromoDurationPreset[] = [
  {
    id: 'full-150',
    label: '2:30 Full VFX Cut',
    durationSec: 150,
    timeScale: 1,
    badge: '10×',
  },
  {
    id: 'reel-60',
    label: '1:00 Fast Cut',
    durationSec: 60,
    timeScale: 150 / 60,
    badge: '2.5×',
  },
  {
    id: 'short-30',
    label: '0:30 Hyper Teaser',
    durationSec: 30,
    timeScale: 150 / 30,
    badge: '5×',
  },
];

export type PromoSceneId =
  | 'overture'
  | 'shatter'
  | 'video'
  | 'bgremove'
  | 'studio3d'
  | 'pdf'
  | 'aihub'
  | 'privacy'
  | 'montage'
  | 'cta';

export interface PromoSceneDef {
  id: PromoSceneId;
  chapter: string;
  label: string;
  shortLabel: string;
  startSec: number;
  endSec: number;
}

export const PROMO_SCENES: readonly PromoSceneDef[] = [
  { id: 'overture', chapter: 'I', label: 'Overture: The Cloud Problem', shortLabel: '1. Overture', startSec: 0, endSec: 15 },
  { id: 'shatter', chapter: 'II', label: 'The 10MB Wall Shatters', shortLabel: '2. Shatter', startSec: 15, endSec: 30 },
  { id: 'video', chapter: 'III', label: 'Discord 10MB Video Engine', shortLabel: '3. Video 10MB', startSec: 30, endSec: 46 },
  { id: 'bgremove', chapter: 'IV', label: 'Neural AI Background Cutout', shortLabel: '4. AI Cutout', startSec: 46, endSec: 62 },
  { id: 'studio3d', chapter: 'V', label: '3D Studio & Volumetric Mesh', shortLabel: '5. 3D Studio', startSec: 62, endSec: 78 },
  { id: 'pdf', chapter: 'VI', label: 'PDF Toolkit & Document Vault', shortLabel: '6. PDF Vault', startSec: 78, endSec: 94 },
  { id: 'aihub', chapter: 'VII', label: 'Local AI Studio Hub', shortLabel: '7. AI Hub', startSec: 94, endSec: 110 },
  { id: 'privacy', chapter: 'VIII', label: 'Zero-Upload Privacy Fortress', shortLabel: '8. Privacy', startSec: 110, endSec: 126 },
  { id: 'montage', chapter: 'IX', label: 'Hyper-Speed Tool Montage', shortLabel: '9. Montage', startSec: 126, endSec: 140 },
  { id: 'cta', chapter: 'X', label: 'Grand Finale & Call to Action', shortLabel: '10. Finale', startSec: 140, endSec: 150 },
];

export interface ActivePromoScene {
  scene: PromoSceneDef;
  index: number;
  localSec: number;
  durationSec: number;
  progress: number;
  globalSec: number;
  globalProgress: number;
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function segmentProgress(timeSec: number, startSec: number, endSec: number): number {
  const span = endSec - startSec;
  if (span <= 0) return 1;
  return clamp01((timeSec - startSec) / span);
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInCubic(t: number): number {
  const x = clamp01(t);
  return x * x * x;
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutBack(t: number): number {
  const x = clamp01(t);
  if (x === 0) return 0;
  if (x === 1) return 1;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function easeOutExpo(t: number): number {
  const x = clamp01(t);
  if (x === 0) return 0;
  if (x === 1) return 1;
  return 1 - Math.pow(2, -10 * x);
}

export function resolvePromoScene(timeSec: number): ActivePromoScene {
  const clamped = Math.max(0, Math.min(PROMO_DURATION_SEC, Number.isFinite(timeSec) ? timeSec : 0));
  let index = PROMO_SCENES.length - 1;
  for (let i = 0; i < PROMO_SCENES.length; i++) {
    if (clamped < PROMO_SCENES[i].endSec || i === PROMO_SCENES.length - 1) {
      index = i;
      break;
    }
  }
  const scene = PROMO_SCENES[index];
  const durationSec = scene.endSec - scene.startSec;
  const localSec = Math.max(0, Math.min(durationSec, clamped - scene.startSec));
  return {
    scene,
    index,
    localSec,
    durationSec,
    progress: clamp01(localSec / durationSec),
    globalSec: clamped,
    globalProgress: clamp01(clamped / PROMO_DURATION_SEC),
  };
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function seededUnit(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export interface StarParticle {
  x: number; // -1..1 normalized
  y: number; // -1..1 normalized
  depth: number; // 0.2..1.8
  speed: number;
  size: number;
  tint: 'cyan' | 'indigo' | 'white' | 'emerald';
}

export function createStarfield(count = 110): StarParticle[] {
  const list: StarParticle[] = [];
  for (let i = 0; i < count; i++) {
    const r1 = seededUnit(i * 7 + 1);
    const r2 = seededUnit(i * 7 + 2);
    const r3 = seededUnit(i * 7 + 3);
    const r4 = seededUnit(i * 7 + 4);
    const tint: StarParticle['tint'] =
      i % 7 === 0 ? 'emerald' : i % 3 === 0 ? 'indigo' : i % 2 === 0 ? 'cyan' : 'white';
    list.push({
      x: r1 * 2 - 1,
      y: r2 * 2 - 1,
      depth: 0.25 + r3 * 1.65,
      speed: 0.14 + r4 * 0.42,
      size: 1.5 + r3 * 4.8,
      tint,
    });
  }
  return list;
}

export const STAR_PARTICLES: readonly StarParticle[] = createStarfield(110);

export interface ShatterShard {
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  rotation: number;
  vRot: number;
  size: number;
  points: ReadonlyArray<{ x: number; y: number }>;
  hue: 'red' | 'amber' | 'cyan' | 'slate';
}

export function createErrorShards(count = 64): ShatterShard[] {
  const shards: ShatterShard[] = [];
  for (let i = 0; i < count; i++) {
    const r1 = seededUnit(i * 5 + 11);
    const r2 = seededUnit(i * 5 + 12);
    const r3 = seededUnit(i * 5 + 13);
    const r4 = seededUnit(i * 5 + 14);
    const ox = (r1 - 0.5) * 760;
    const oy = (r2 - 0.5) * 190;
    const angle = Math.atan2(oy, ox + (r3 - 0.5) * 80);
    const speed = 340 + r3 * 980;
    const size = 18 + r2 * 52;
    const hue: ShatterShard['hue'] =
      i % 7 === 0 ? 'cyan' : i % 5 === 0 ? 'amber' : i % 3 === 0 ? 'slate' : 'red';
    shards.push({
      ox,
      oy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 180 - r4 * 320,
      rotation: (r1 - 0.5) * Math.PI * 2,
      vRot: (r2 - 0.5) * 14,
      size,
      points: [
        { x: -0.65 * size, y: -0.3 * size },
        { x: 0.72 * size, y: -0.2 * size },
        { x: (r4 - 0.3) * 0.6 * size, y: 0.78 * size },
      ],
      hue,
    });
  }
  return shards;
}

export const ERROR_SHARDS: readonly ShatterShard[] = createErrorShards(64);

export interface VideoShrinkState {
  dropProgress: number;
  compressProgress: number;
  sizeMb: number;
  isComplete: boolean;
  elapsedLabel: string;
}

export const SOURCE_VIDEO_MB = 48.2;
export const TARGET_VIDEO_MB = 8.9;

export function computeVideoShrinkState(localSec: number): VideoShrinkState {
  const dropProgress = easeOutBack(segmentProgress(localSec, 0.8, 3.0));
  const compressProgress = easeInOutCubic(segmentProgress(localSec, 4.2, 10.6));
  const sizeMb = SOURCE_VIDEO_MB - (SOURCE_VIDEO_MB - TARGET_VIDEO_MB) * compressProgress;
  const elapsedSec = Math.min(0.3, Math.max(0, compressProgress * 0.3));
  return {
    dropProgress,
    compressProgress,
    sizeMb: Math.round(sizeMb * 10) / 10,
    isComplete: compressProgress >= 0.995,
    elapsedLabel: `${elapsedSec.toFixed(1)}s`,
  };
}

export interface CameraShake {
  dx: number;
  dy: number;
  rot: number;
}

export function computeCameraShake(timeSec: number, triggerSec: number, durationSec: number, amplitude = 22): CameraShake {
  const dt = timeSec - triggerSec;
  if (dt < 0 || dt > durationSec || durationSec <= 0) {
    return { dx: 0, dy: 0, rot: 0 };
  }
  const decay = 1 - dt / durationSec;
  const power = decay * decay * amplitude;
  return {
    dx: Math.sin(dt * 97.3) * power,
    dy: Math.cos(dt * 123.7) * power * 0.85,
    rot: Math.sin(dt * 71.1) * decay * decay * 0.016,
  };
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ProjectedVertex {
  x: number;
  y: number;
  z: number;
}

// Multi-tier crystalline diamond-prism mesh for VFX 3D Studio showcase
export const PRISM_VERTICES: readonly Vec3[] = [
  { x: 0, y: -1.65, z: 0 }, // 0 top apex
  // Upper crown ring (indices 1..6)
  ...Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return { x: Math.cos(a) * 0.72, y: -0.78, z: Math.sin(a) * 0.72 };
  }),
  // Equatorial girdle ring (indices 7..12)
  ...Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    return { x: Math.cos(a) * 1.15, y: 0.05, z: Math.sin(a) * 1.15 };
  }),
  // Lower pavilion ring (indices 13..18)
  ...Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return { x: Math.cos(a) * 0.62, y: 0.85, z: Math.sin(a) * 0.62 };
  }),
  { x: 0, y: 1.55, z: 0 }, // 19 bottom apex
];

export const PRISM_FACES: readonly (readonly [number, number, number])[] = (() => {
  const faces: Array<readonly [number, number, number]> = [];
  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6;
    const u1 = 1 + i;
    const u2 = 1 + next;
    const m1 = 7 + i;
    const m2 = 7 + next;
    const l1 = 13 + i;
    const l2 = 13 + next;
    faces.push([0, u1, u2]);
    faces.push([u1, m1, u2]);
    faces.push([u2, m1, m2]);
    faces.push([m1, l1, m2]);
    faces.push([m2, l1, l2]);
    faces.push([19, l2, l1]);
  }
  return faces;
})();

export const PRISM_EDGES: readonly (readonly [number, number])[] = (() => {
  const seen = new Set<string>();
  const edges: Array<readonly [number, number]> = [];
  for (const [a, b, c] of PRISM_FACES) {
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const lo = Math.min(p, q);
      const hi = Math.max(p, q);
      const key = `${lo}:${hi}`;
      if (!seen.has(key)) {
        seen.add(key);
        edges.push([lo, hi]);
      }
    }
  }
  return edges;
})();

export function buildOrbitRingVertices(radius = 1.68, segments = 40, tiltX = 0.35): Vec3[] {
  const pts: Vec3[] = [];
  const cosT = Math.cos(tiltX);
  const sinT = Math.sin(tiltX);
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const x = Math.cos(a) * radius;
    const z0 = Math.sin(a) * radius;
    pts.push({
      x,
      y: -z0 * sinT,
      z: z0 * cosT,
    });
  }
  return pts;
}

export const ORBIT_RING_VERTICES: readonly Vec3[] = buildOrbitRingVertices(1.68, 40, 0.38);

export function projectPrismVertex(
  v: Vec3,
  rotY: number,
  rotX: number,
  centerX: number,
  centerY: number,
  scale: number
): ProjectedVertex {
  const cosY = Math.cos(rotY);
  const sinY = Math.sin(rotY);
  const x1 = v.x * cosY + v.z * sinY;
  const z1 = -v.x * sinY + v.z * cosY;

  const cosX = Math.cos(rotX);
  const sinX = Math.sin(rotX);
  const y2 = v.y * cosX - z1 * sinX;
  const z2 = v.y * sinX + z1 * cosX;

  const perspective = 4.6 / (4.6 - z2);
  return {
    x: centerX + x1 * scale * perspective,
    y: centerY + y2 * scale * perspective,
    z: z2,
  };
}

export const RECORDER_MIME_CANDIDATES: readonly string[] = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

export const RECORDER_MIME_WITH_AUDIO_CANDIDATES: readonly string[] = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

export function pickPromoRecorderMime(
  isTypeSupported?: (mimeType: string) => boolean,
  includeAudio = false
): string | null {
  if (typeof isTypeSupported !== 'function') return null;
  const list = includeAudio ? RECORDER_MIME_WITH_AUDIO_CANDIDATES : RECORDER_MIME_CANDIDATES;
  for (const candidate of list) {
    try {
      if (isTypeSupported(candidate)) return candidate;
    } catch {
      // Ignore invalid MIME query exceptions on older Safari builds.
    }
  }
  return null;
}
