import type * as ThreeNS from 'three';
import { extractGlyphContoursFromMask } from './threeMeshBuilder';
import { autoCutoutBorderFlood, inpaintTransparentBorderRgb } from './volumetric3d';

/**
 * Returns true if at least ~4% of pixels are transparent (alpha < threshold),
 * meaning the source image already has a subject cutout rather than a solid rectangle.
 */
export function hasSignificantTransparency(
  rgba: Uint8ClampedArray,
  alphaThreshold = 128
): boolean {
  const total = Math.floor(rgba.length / 4);
  if (total === 0) return false;
  let transparentCount = 0;
  const step = total > 20000 ? Math.floor(total / 20000) : 1;
  let sampled = 0;
  for (let i = 0; i < total; i += step) {
    sampled++;
    if (rgba[i * 4 + 3] < alphaThreshold) {
      transparentCount++;
    }
  }
  return sampled > 0 && transparentCount / sampled >= 0.04;
}

/**
 * Samples the dominant vibrant color from opaque subject pixels (alpha >= threshold),
 * weighting by saturation and edge proximity so beveled 3D emblem rims harmonize
 * naturally with the uploaded logo or photo subject.
 */
export function sampleDominantSubjectColor(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold = 128
): string {
  const total = Math.min(width * height, Math.floor(rgba.length / 4));
  if (total <= 0) return '#38BDF8';

  const step = Math.max(1, Math.floor(total / 8000));
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let wSum = 0;

  let fbR = 0;
  let fbG = 0;
  let fbB = 0;
  let fbCount = 0;

  for (let i = 0; i < total; i += step) {
    const o = i * 4;
    const a = rgba[o + 3] ?? 0;
    if (a < alphaThreshold) continue;
    const r = rgba[o] ?? 0;
    const g = rgba[o + 1] ?? 0;
    const b = rgba[o + 2] ?? 0;

    fbR += r;
    fbG += g;
    fbB += b;
    fbCount++;

    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const sat = max > 0 ? (max - min) / max : 0;
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

    // Favor saturated, mid-to-bright colors rather than muddy shadows or pure white
    const lumScore = lum > 0.12 && lum < 0.92 ? 1.0 : 0.25;
    const w = (0.15 + sat * sat * 3.0) * lumScore;
    rSum += r * w;
    gSum += g * w;
    bSum += b * w;
    wSum += w;
  }

  if (fbCount === 0) return '#38BDF8';
  const finalR = Math.round(wSum > 0.01 ? rSum / wSum : fbR / fbCount);
  const finalG = Math.round(wSum > 0.01 ? gSum / wSum : fbG / fbCount);
  const finalB = Math.round(wSum > 0.01 ? bSum / wSum : fbB / fbCount);

  const hex = (n: number) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${hex(finalR)}${hex(finalG)}${hex(finalB)}`;
}

export interface EmblemExtrudeOptions {
  resolution?: number;
  depth?: number;
  bevelThickness?: number;
  bevelSize?: number;
  bevelSegments?: number;
  curveSegments?: number;
  alphaThreshold?: number;
  autoCutout?: boolean;
  wireframe?: boolean;
}

/**
 * Mode 1 — Sculpted Full-Color 3D Relief Emblem:
 * Traces outer cutout contour + inner holes (alpha >= 128) via Marching Squares + Chaikin
 * corner smoothing, extrudes with silky 5-segment bevels, projects exact planar sRGB UVs
 * onto the front & back faces, and wraps the beveled rim in a matching vibrant PBR color.
 */
export function buildEmblemExtrudeObject(
  THREE: typeof ThreeNS,
  sourceCanvas: HTMLCanvasElement,
  options: EmblemExtrudeOptions = {}
): ThreeNS.Object3D {
  const srcW = Math.max(1, sourceCanvas.width);
  const srcH = Math.max(1, sourceCanvas.height);
  const aspect = srcW / srcH;

  const maxRes = Math.max(80, Math.min(240, Math.round(options.resolution ?? 180)));
  const gridW = aspect >= 1 ? maxRes : Math.max(32, Math.round(maxRes * aspect));
  const gridH = aspect >= 1 ? Math.max(32, Math.round(maxRes / aspect)) : maxRes;
  const alphaCutoff = Math.max(1, Math.min(250, options.alphaThreshold ?? 128));

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = gridW;
  sampleCanvas.height = gridH;
  const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx) throw new Error('Canvas 2D context unavailable for 3D emblem.');
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = 'high';
  sCtx.drawImage(sourceCanvas, 0, 0, gridW, gridH);

  const imgData = sCtx.getImageData(0, 0, gridW, gridH);
  const rgba =
    options.autoCutout !== false && !hasSignificantTransparency(imgData.data, alphaCutoff)
      ? autoCutoutBorderFlood(imgData.data, gridW, gridH, 42)
      : imgData.data;

  // Binary alpha mask (alpha >= 128 excluded if below cutoff)
  const mask = new Uint8Array(gridW * gridH);
  let solidCount = 0;
  for (let i = 0; i < gridW * gridH; i++) {
    if (rgba[i * 4 + 3] >= alphaCutoff) {
      mask[i] = 1;
      solidCount++;
    }
  }

  // Safety fallback if mask is empty (e.g. ultra-faint image)
  if (solidCount < 16) {
    for (let y = 2; y < gridH - 2; y++) {
      for (let x = 2; x < gridW - 2; x++) {
        mask[y * gridW + x] = 1;
      }
    }
  }

  // Target world span ~2.2 units for consistent Studio 3D framing
  const worldScale = 2.2 / Math.max(1, gridW, gridH);
  const contours = extractGlyphContoursFromMask(mask, gridW, gridH, {
    scale: worldScale,
    simplifyEpsilon: 0.72,
    smoothIterations: 2,
    minArea: Math.max(14, Math.round(gridW * gridH * 0.0007)),
  });

  if (contours.length === 0) {
    throw new Error('Could not trace an emblem contour from this image.');
  }

  // Build Three.js Shape + Path holes
  const shapes: ThreeNS.Shape[] = [];
  for (const c of contours) {
    if (c.outer.length < 3) continue;
    const shape = new THREE.Shape();
    shape.moveTo(c.outer[0][0], c.outer[0][1]);
    for (let i = 1; i < c.outer.length; i++) {
      shape.lineTo(c.outer[i][0], c.outer[i][1]);
    }
    shape.closePath();

    for (const hole of c.holes) {
      if (hole.length < 3) continue;
      const holePath = new THREE.Path();
      holePath.moveTo(hole[0][0], hole[0][1]);
      for (let i = 1; i < hole.length; i++) {
        holePath.lineTo(hole[i][0], hole[i][1]);
      }
      holePath.closePath();
      shape.holes.push(holePath);
    }
    shapes.push(shape);
  }

  const extrudeDepth = Math.max(0.08, Math.min(1.4, options.depth ?? 0.35));
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: options.bevelThickness ?? 0.045,
    bevelSize: options.bevelSize ?? 0.035,
    bevelSegments: options.bevelSegments ?? 5,
    curveSegments: options.curveSegments ?? 24,
  });

  // Compute exact planar UVs across the full grid plane so texture aligns pixel-for-pixel
  const worldW = gridW * worldScale;
  const worldH = gridH * worldScale;
  const minX = -worldW / 2;
  const minY = -worldH / 2;

  const posAttr = geo.attributes.position as ThreeNS.BufferAttribute;
  const uvArr = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    const u = Math.max(0, Math.min(1, (x - minX) / Math.max(1e-5, worldW)));
    const v = Math.max(0, Math.min(1, (y - minY) / Math.max(1e-5, worldH)));
    uvArr[i * 2] = u;
    uvArr[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  geo.translate(0, 0, -extrudeDepth / 2);
  geo.computeVertexNormals();

  // Prepare crisp border-inpainted sRGB CanvasTexture matching full image aspect
  const texW = Math.min(768, Math.max(64, srcW));
  const texH = Math.min(768, Math.max(64, srcH));
  const texCanvas = document.createElement('canvas');
  texCanvas.width = texW;
  texCanvas.height = texH;
  const tCtx = texCanvas.getContext('2d', { willReadFrequently: true });
  if (tCtx) {
    tCtx.imageSmoothingEnabled = true;
    tCtx.imageSmoothingQuality = 'high';
    tCtx.drawImage(sourceCanvas, 0, 0, texW, texH);
    const tData = tCtx.getImageData(0, 0, texW, texH);
    const bleached = inpaintTransparentBorderRgb(tData.data, texW, texH, Math.min(alphaCutoff, 64), 4);
    tData.data.set(bleached);
    tCtx.putImageData(tData, 0, 0);
  }

  const texture = new THREE.CanvasTexture(texCanvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;

  const rimHex = sampleDominantSubjectColor(rgba, gridW, gridH, alphaCutoff);

  // Material 0: front & back caps (full-color image texture)
  const capMaterial = new THREE.MeshStandardMaterial({
    map: texture,
    roughness: 0.35,
    metalness: 0.12,
    wireframe: Boolean(options.wireframe),
  });

  // Material 1: beveled rim & extruded side walls (matching vibrant dominant color)
  const rimMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimHex),
    roughness: 0.35,
    metalness: 0.15,
    wireframe: Boolean(options.wireframe),
  });

  const mesh = new THREE.Mesh(geo, [capMaterial, rimMaterial]);
  mesh.name = 'emblem-3d-mesh';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
