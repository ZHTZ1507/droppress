/**
 * Pure utilities, presets, and heightfield math for the lazy-loaded Three.js 3D Studio.
 * Zero Three.js runtime imports here so this module stays tiny and unit-testable in Node.
 */

export type LightingPresetId = 'obsidian-rim' | 'daylight-softbox' | 'cyber-neon';

export type PrimitiveKind =
  | 'box'
  | 'sphere'
  | 'cylinder'
  | 'cone'
  | 'torus'
  | 'icosahedron';

export interface LightingPresetConfig {
  id: LightingPresetId;
  label: string;
  background: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  gridPrimary: string;
  gridSecondary: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  keyColor: string;
  keyIntensity: number;
  keyPosition: [number, number, number];
  fillColor: string;
  fillIntensity: number;
  fillPosition: [number, number, number];
  rimColor: string;
  rimIntensity: number;
  rimPosition: [number, number, number];
  exposure: number;
  isLight: boolean;
}

export interface MeshStats {
  meshes: number;
  vertices: number;
  triangles: number;
  width: number;
  height: number;
  depth: number;
}

export interface TransformState {
  posX: number;
  posY: number;
  posZ: number;
  rotX: number; // degrees
  rotY: number; // degrees
  rotZ: number; // degrees
  scale: number;
}

export interface MaterialState {
  color: string;
  metalness: number; // 0..1
  roughness: number; // 0..1
  emissive: string;
  emissiveIntensity: number; // 0..2
  wireframe: boolean;
}

export type MaterialPresetId =
  | 'original'
  | 'brushed-gold'
  | 'liquid-chrome'
  | 'frosted-glass'
  | 'cyber-neon'
  | 'clay';

export interface MaterialPresetSpec {
  id: MaterialPresetId;
  color: string;
  metalness: number;
  roughness: number;
  emissive: string;
  emissiveIntensity: number;
}

export const MATERIAL_PRESETS: Record<MaterialPresetId, MaterialPresetSpec> = {
  original: {
    id: 'original',
    color: '#FFFFFF',
    metalness: 0.14,
    roughness: 0.36,
    emissive: '#000000',
    emissiveIntensity: 0,
  },
  'brushed-gold': {
    id: 'brushed-gold',
    color: '#F59E0B',
    metalness: 0.94,
    roughness: 0.22,
    emissive: '#451A03',
    emissiveIntensity: 0.08,
  },
  'liquid-chrome': {
    id: 'liquid-chrome',
    color: '#E2E8F0',
    metalness: 1.0,
    roughness: 0.06,
    emissive: '#000000',
    emissiveIntensity: 0,
  },
  'frosted-glass': {
    id: 'frosted-glass',
    color: '#E0F2FE',
    metalness: 0.05,
    roughness: 0.18,
    emissive: '#0891B2',
    emissiveIntensity: 0.06,
  },
  'cyber-neon': {
    id: 'cyber-neon',
    color: '#22D3EE',
    metalness: 0.35,
    roughness: 0.24,
    emissive: '#06B6D4',
    emissiveIntensity: 0.9,
  },
  clay: {
    id: 'clay',
    color: '#E5E7EB',
    metalness: 0.02,
    roughness: 0.88,
    emissive: '#000000',
    emissiveIntensity: 0,
  },
};

export const SUPPORTED_3D_EXTENSIONS = ['glb', 'gltf', 'obj', 'stl'] as const;
export type Supported3DExtension = (typeof SUPPORTED_3D_EXTENSIONS)[number];

export const DEFAULT_TRANSFORM: TransformState = {
  posX: 0,
  posY: 0,
  posZ: 0,
  rotX: 0,
  rotY: 0,
  rotZ: 0,
  scale: 1,
};

export const DEFAULT_MATERIAL: MaterialState = {
  color: '#38BDF8',
  metalness: 0.72,
  roughness: 0.24,
  emissive: '#06B6D4',
  emissiveIntensity: 0.18,
  wireframe: false,
};

export const PRIMITIVE_OPTIONS: { id: PrimitiveKind; label: string }[] = [
  { id: 'box', label: 'Box' },
  { id: 'sphere', label: 'Sphere' },
  { id: 'cylinder', label: 'Cylinder' },
  { id: 'cone', label: 'Cone' },
  { id: 'torus', label: 'Torus' },
  { id: 'icosahedron', label: 'Icosahedron' },
];

export const LIGHTING_PRESETS: Record<LightingPresetId, LightingPresetConfig> = {
  'obsidian-rim': {
    id: 'obsidian-rim',
    label: 'Obsidian Rim',
    background: '#090D16',
    fogColor: '#090D16',
    fogNear: 10,
    fogFar: 28,
    gridPrimary: '#1E293B',
    gridSecondary: '#111827',
    hemiSky: '#67E8F9',
    hemiGround: '#1E1B4B',
    hemiIntensity: 0.65,
    keyColor: '#FFF7ED',
    keyIntensity: 2.1,
    keyPosition: [4.5, 6.5, 5],
    fillColor: '#6366F1',
    fillIntensity: 0.85,
    fillPosition: [-5, 2.5, 3],
    rimColor: '#06B6D4',
    rimIntensity: 1.9,
    rimPosition: [-2, 4, -5.5],
    exposure: 1.12,
    isLight: false,
  },
  'daylight-softbox': {
    id: 'daylight-softbox',
    label: 'Daylight Softbox',
    background: '#E8EDF5',
    fogColor: '#E8EDF5',
    fogNear: 11,
    fogFar: 30,
    gridPrimary: '#94A3B8',
    gridSecondary: '#CBD5E1',
    hemiSky: '#FFFFFF',
    hemiGround: '#94A3B8',
    hemiIntensity: 1.1,
    keyColor: '#FFFBF2',
    keyIntensity: 2.35,
    keyPosition: [5, 7.5, 4.5],
    fillColor: '#DBEAFE',
    fillIntensity: 1.15,
    fillPosition: [-5, 4, 3.5],
    rimColor: '#FFFFFF',
    rimIntensity: 0.9,
    rimPosition: [0, 5, -6],
    exposure: 1.0,
    isLight: true,
  },
  'cyber-neon': {
    id: 'cyber-neon',
    label: 'Cyber Neon',
    background: '#050814',
    fogColor: '#050814',
    fogNear: 9,
    fogFar: 26,
    gridPrimary: '#0891B2',
    gridSecondary: '#1E1B4B',
    hemiSky: '#22D3EE',
    hemiGround: '#4C1D95',
    hemiIntensity: 0.75,
    keyColor: '#22D3EE',
    keyIntensity: 2.25,
    keyPosition: [4.5, 5, 4.5],
    fillColor: '#E879F9',
    fillIntensity: 1.75,
    fillPosition: [-5, 2.5, 2.5],
    rimColor: '#6366F1',
    rimIntensity: 2.2,
    rimPosition: [0, 4.5, -5.5],
    exposure: 1.18,
    isLight: false,
  },
};

export function get3DFileExtension(filename: string): Supported3DExtension | null {
  const idx = filename.lastIndexOf('.');
  if (idx < 0) return null;
  const ext = filename.slice(idx + 1).toLowerCase();
  return (SUPPORTED_3D_EXTENSIONS as readonly string[]).includes(ext)
    ? (ext as Supported3DExtension)
    : null;
}

export function is3DModelFile(file: { name: string; type?: string }): boolean {
  if (get3DFileExtension(file.name)) return true;
  const mime = (file.type || '').toLowerCase();
  return (
    mime === 'model/gltf-binary' ||
    mime === 'model/gltf+json' ||
    mime === 'model/obj' ||
    mime === 'model/stl'
  );
}

/**
 * Computes a normalized unit scale factor so arbitrary imported meshes fit nicely
 * inside a consistent 2.2-unit studio showcase volume.
 */
export function computeAutoFitScale(
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  targetExtent = 2.2
): number {
  const maxDim = Math.max(sizeX, sizeY, sizeZ, 0.0001);
  return Number((targetExtent / maxDim).toFixed(4));
}

/**
 * Samples RGBA image pixel data into a normalized luminance heightfield array (0..1)
 * for the Image-to-3D Relief Extruder. Alpha-transparent pixels drop smoothly to 0.
 */
export function sampleHeightfieldFromRgba(
  rgba: Uint8ClampedArray | number[],
  width: number,
  height: number,
  invert = false
): Float32Array {
  const count = Math.max(0, width * height);
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const idx = i * 4;
    const r = rgba[idx] ?? 0;
    const g = rgba[idx + 1] ?? 0;
    const b = rgba[idx + 2] ?? 0;
    const a = (rgba[idx + 3] ?? 255) / 255;
    // Rec. 709 relative luminance
    let lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
    if (lum <= 1e-6) lum = 0;
    else if (lum >= 1 - 1e-6) lum = 1;
    if (invert) lum = 1 - lum;
    out[i] = Math.max(0, Math.min(1, lum * a));
  }
  return out;
}

export function formatCountCompact(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

export function replaceFileExt(filename: string, nextExt: string): string {
  const cleanBase = filename.replace(/\.[^.]+$/, '').trim() || 'droppress-model';
  return `${cleanBase}.${nextExt.replace(/^\./, '')}`;
}
