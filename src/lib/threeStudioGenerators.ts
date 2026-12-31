import type * as ThreeNS from 'three';
import {
  applyCurvedArcToPositions,
  buildAlphaExtrudeArrays,
  buildReliefSlabArrays,
  buildVoxelGridData,
  extractGlyphContoursFromMask,
  getFontCssForText3D,
  type Image3DMode,
  type MeshArrays,
  type Text3DFontId,
  type Text3DPresetId,
} from './threeMeshBuilder';
import { buildEmblemExtrudeObject } from './emblem3d';
import {
  autoCutoutBorderFlood,
  buildVolumetricInflatedMeshArrays,
  inpaintTransparentBorderRgb,
} from './volumetric3d';

export interface Image3DBuildParams {
  mode: Image3DMode;
  resolution: number; // 48..200 for relief/volumetric, 32..96 for cutout, 16..52 for voxel
  depth: number;
  baseThickness: number;
  smoothing: number;
  invert: boolean;
  alphaThreshold: number;
  wireframe: boolean;
  autoCutout?: boolean;
  microDetail?: number;
  /** Optional normalized [0..1] neural depth map matching sourceCanvas or depthMapWidth x depthMapHeight. */
  depthMap?: Float32Array;
  depthMapWidth?: number;
  depthMapHeight?: number;
}

export interface Text3DBuildParams {
  text: string;
  font: Text3DFontId;
  preset: Text3DPresetId;
  frontColor: string;
  sideColor: string;
  depth: number;
  bevelThickness: number;
  bevelSize: number;
  letterSpacing: number;
  curvedArc: boolean;
  wireframe: boolean;
}

/**
 * Draws a crisp, transparent-background vibrant multi-color emblem canvas
 * so users can immediately test Relief Slab, Logo Cutout, and Voxel Blocks in 1 click.
 */
export function createSampleColorfulLogoCanvas(): HTMLCanvasElement {
  const size = 320;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  ctx.clearRect(0, 0, size, size);

  // Rounded hexagonal shield badge with vivid gradient border
  const cx = size / 2;
  const cy = size / 2;
  const drawHex = (r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 2;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  // Outer glowing rainbow-cyan shield
  const outerGrad = ctx.createLinearGradient(40, 30, size - 40, size - 30);
  outerGrad.addColorStop(0, '#06B6D4');
  outerGrad.addColorStop(0.35, '#6366F1');
  outerGrad.addColorStop(0.7, '#EC4899');
  outerGrad.addColorStop(1, '#F59E0B');
  drawHex(134);
  ctx.fillStyle = outerGrad;
  ctx.fill();

  // Inner dark glossy plate
  drawHex(112);
  const innerGrad = ctx.createRadialGradient(cx - 24, cy - 30, 12, cx, cy, 120);
  innerGrad.addColorStop(0, '#1E293B');
  innerGrad.addColorStop(1, '#0F172A');
  ctx.fillStyle = innerGrad;
  ctx.fill();

  // Vibrant teal/gold/coral flame-prism emblem inside
  const leftFacet = ctx.createLinearGradient(cx, cy - 78, cx - 58, cy + 56);
  leftFacet.addColorStop(0, '#67E8F9');
  leftFacet.addColorStop(0.55, '#06B6D4');
  leftFacet.addColorStop(1, '#2563EB');
  ctx.fillStyle = leftFacet;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 78);
  ctx.bezierCurveTo(cx, cy - 78, cx - 64, cy - 4, cx - 64, cy + 32);
  ctx.arc(cx, cy + 32, 64, Math.PI, Math.PI * 0.5, true);
  ctx.lineTo(cx, cy - 78);
  ctx.closePath();
  ctx.fill();

  const rightFacet = ctx.createLinearGradient(cx, cy - 78, cx + 62, cy + 64);
  rightFacet.addColorStop(0, '#FDE047');
  rightFacet.addColorStop(0.42, '#FB7185');
  rightFacet.addColorStop(1, '#8B5CF6');
  ctx.fillStyle = rightFacet;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 78);
  ctx.bezierCurveTo(cx, cy - 78, cx + 64, cy - 4, cx + 64, cy + 32);
  ctx.arc(cx, cy + 32, 64, 0, Math.PI * 0.5, false);
  ctx.lineTo(cx, cy - 78);
  ctx.closePath();
  ctx.fill();

  // Inner bright diamond star highlight
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 30);
  ctx.lineTo(cx + 26, cy + 20);
  ctx.lineTo(cx, cy + 50);
  ctx.lineTo(cx - 26, cy + 20);
  ctx.closePath();
  ctx.globalAlpha = 0.85;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Crisp gold specular dot
  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.arc(cx - 22, cy - 2, 10, 0, Math.PI * 2);
  ctx.fill();

  // Orbit accent dots
  for (const [dx, dy, col] of [
    [-78, -62, '#22D3EE'],
    [82, -52, '#F472B6'],
    [76, 68, '#FBBF24'],
  ] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx + dx, cy + dy, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

/**
 * Converts our pure MeshArrays into a color-managed Three.js BufferGeometry
 * using THREE.Color().setRGB(..., THREE.SRGBColorSpace) so colors never look washed out.
 */
function meshArraysToGeometry(THREE: typeof ThreeNS, arrays: MeshArrays): ThreeNS.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arrays.positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(arrays.uvs, 2));

  // Convert sRGB vertex color array to linear working space for PBR tone mapping
  const linearColors = new Float32Array(arrays.colors.length);
  const tmpColor = new THREE.Color();
  for (let i = 0; i < arrays.colors.length; i += 3) {
    tmpColor.setRGB(
      arrays.colors[i],
      arrays.colors[i + 1],
      arrays.colors[i + 2],
      THREE.SRGBColorSpace
    );
    linearColors[i] = tmpColor.r;
    linearColors[i + 1] = tmpColor.g;
    linearColors[i + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(linearColors, 3));
  geo.setIndex(new THREE.BufferAttribute(arrays.indices, 1));
  geo.computeVertexNormals();
  return geo;
}

export async function buildImage3DObject(
  THREE: typeof ThreeNS,
  sourceCanvas: HTMLCanvasElement,
  params: Image3DBuildParams
): Promise<ThreeNS.Object3D> {
  const srcW = Math.max(1, sourceCanvas.width);
  const srcH = Math.max(1, sourceCanvas.height);
  const aspect = srcW / srcH;

  if (params.mode === 'emblem') {
    return buildEmblemExtrudeObject(THREE, sourceCanvas, {
      resolution: params.resolution,
      depth: Math.max(0.18, params.depth * 0.56),
      bevelThickness: 0.045,
      bevelSize: 0.035,
      bevelSegments: 5,
      curveSegments: 24,
      alphaThreshold: Math.max(128, params.alphaThreshold),
      autoCutout: params.autoCutout,
      wireframe: params.wireframe,
    });
  }

  if (params.mode === 'volumetric') {
    const maxVol = Math.max(56, Math.min(180, Math.round(params.resolution)));
    const gridW = aspect >= 1 ? maxVol : Math.max(24, Math.round(maxVol * aspect));
    const gridH = aspect >= 1 ? Math.max(24, Math.round(maxVol / aspect)) : maxVol;

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = gridW;
    sampleCanvas.height = gridH;
    const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sCtx) throw new Error('Canvas 2D context unavailable.');
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(sourceCanvas, 0, 0, gridW, gridH);
    const rawRgba = sCtx.getImageData(0, 0, gridW, gridH).data;
    const rgba =
      params.autoCutout !== false
        ? autoCutoutBorderFlood(rawRgba, gridW, gridH, 44)
        : rawRgba;

    let gridDepth: Float32Array | undefined;
    if (params.depthMap && params.depthMap.length > 0) {
      const dmW = params.depthMapWidth ?? srcW;
      const dmH = params.depthMapHeight ?? srcH;
      if (dmW === gridW && dmH === gridH && params.depthMap.length === gridW * gridH) {
        gridDepth = params.depthMap;
      } else if (dmW > 0 && dmH > 0) {
        gridDepth = new Float32Array(gridW * gridH);
        const xr = dmW > 1 ? (dmW - 1) / Math.max(1, gridW - 1) : 0;
        const yr = dmH > 1 ? (dmH - 1) / Math.max(1, gridH - 1) : 0;
        for (let y = 0; y < gridH; y++) {
          const sy = y * yr;
          const y0 = Math.floor(sy);
          const y1 = Math.min(dmH - 1, y0 + 1);
          const fy = sy - y0;
          for (let x = 0; x < gridW; x++) {
            const sx = x * xr;
            const x0 = Math.floor(sx);
            const x1 = Math.min(dmW - 1, x0 + 1);
            const fx = sx - x0;
            const v00 = params.depthMap[y0 * dmW + x0] ?? 0;
            const v10 = params.depthMap[y0 * dmW + x1] ?? 0;
            const v01 = params.depthMap[y1 * dmW + x0] ?? 0;
            const v11 = params.depthMap[y1 * dmW + x1] ?? 0;
            gridDepth[y * gridW + x] =
              (v00 * (1 - fx) + v10 * fx) * (1 - fy) +
              (v01 * (1 - fx) + v11 * fx) * fy;
          }
        }
      }
    }

    const arrays = buildVolumetricInflatedMeshArrays(rgba, gridW, gridH, {
      inflation: Math.max(0.2, params.depth * 1.05),
      microDetail: params.microDetail ?? 0.14,
      alphaThreshold: Math.max(128, params.alphaThreshold),
      smoothing: Math.max(1, Math.min(4, Math.round(params.smoothing + 1))),
      invert: params.invert,
      spanSize: 2.35,
      depthMap: gridDepth,
    });

    const geo = meshArraysToGeometry(THREE, arrays);

    // Crisp full-color CanvasTexture tightly cropped to uvBounds & border-inpainted
    const ub = arrays.uvBounds ?? {
      minX: 0,
      minY: 0,
      maxX: Math.max(1, gridW - 1),
      maxY: Math.max(1, gridH - 1),
      gridW,
      gridH,
    };
    const sx = (ub.minX / ub.gridW) * srcW;
    const sy = (ub.minY / ub.gridH) * srcH;
    const sw = Math.max(1, ((ub.maxX - ub.minX + 1) / ub.gridW) * srcW);
    const sh = Math.max(1, ((ub.maxY - ub.minY + 1) / ub.gridH) * srcH);

    const texCanvas = document.createElement('canvas');
    const maxTex = 512;
    const texScale = Math.min(1, maxTex / Math.max(sw, sh));
    texCanvas.width = Math.max(2, Math.round(sw * texScale));
    texCanvas.height = Math.max(2, Math.round(sh * texScale));
    const tCtx = texCanvas.getContext('2d', { willReadFrequently: true });
    if (tCtx) {
      tCtx.imageSmoothingEnabled = true;
      tCtx.imageSmoothingQuality = 'high';
      tCtx.clearRect(0, 0, texCanvas.width, texCanvas.height);
      tCtx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, texCanvas.width, texCanvas.height);
      const imgData = tCtx.getImageData(0, 0, texCanvas.width, texCanvas.height);
      const cutTex =
        params.autoCutout !== false
          ? autoCutoutBorderFlood(imgData.data, texCanvas.width, texCanvas.height, 44)
          : imgData.data;
      const inpainted = inpaintTransparentBorderRgb(
        cutTex,
        texCanvas.width,
        texCanvas.height,
        Math.max(40, Math.min(200, params.alphaThreshold)),
        6
      );
      imgData.data.set(inpainted);
      tCtx.putImageData(imgData, 0, 0);
    }
    const colorTex = new THREE.CanvasTexture(texCanvas);
    colorTex.colorSpace = THREE.SRGBColorSpace;
    colorTex.anisotropy = 4;
    colorTex.wrapS = THREE.ClampToEdgeWrapping;
    colorTex.wrapT = THREE.ClampToEdgeWrapping;
    colorTex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      map: colorTex,
      color: 0xffffff,
      vertexColors: false,
      roughness: 0.35,
      metalness: 0.14,
      wireframe: params.wireframe,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Volumetric_360_Model';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  if (params.mode === 'voxel') {
    const maxVox = Math.max(14, Math.min(54, Math.round(params.resolution)));
    const gridW = aspect >= 1 ? maxVox : Math.max(8, Math.round(maxVox * aspect));
    const gridH = aspect >= 1 ? Math.max(8, Math.round(maxVox / aspect)) : maxVox;

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = gridW;
    sampleCanvas.height = gridH;
    const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sCtx) throw new Error('Canvas 2D context unavailable.');
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(sourceCanvas, 0, 0, gridW, gridH);
    const rgba = sCtx.getImageData(0, 0, gridW, gridH).data;

    const { voxels, cellSize } = buildVoxelGridData(rgba, gridW, gridH, {
      depth: params.baseThickness + params.depth * 0.3,
      reliefStrength: params.depth * 0.85,
      alphaThreshold: params.alphaThreshold,
      invert: params.invert,
      spanSize: 2.35,
    });

    if (voxels.length === 0) {
      throw new Error('No opaque pixels detected for Voxel conversion.');
    }

    const { RoundedBoxGeometry } = await import(
      'three/examples/jsm/geometries/RoundedBoxGeometry.js'
    );
    const boxSize = cellSize * 0.94;
    const boxGeo = new RoundedBoxGeometry(boxSize, boxSize, 1, 1, boxSize * 0.14);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.08,
      wireframe: params.wireframe,
    });

    const inst = new THREE.InstancedMesh(boxGeo, mat, voxels.length);
    inst.name = 'Voxel_Blocks_Instanced';
    inst.castShadow = true;
    inst.receiveShadow = true;
    inst.userData.isDropPressVoxels = true;

    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    for (let i = 0; i < voxels.length; i++) {
      const v = voxels[i];
      dummy.position.set(v.x, v.y, v.z);
      dummy.scale.set(1, 1, v.depth);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      tmpColor.setRGB(v.r, v.g, v.b, THREE.SRGBColorSpace);
      inst.setColorAt(i, tmpColor);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;

    const group = new THREE.Group();
    group.name = 'Image_3D_Voxels';
    group.add(inst);
    return group;
  }

  if (params.mode === 'cutout') {
    const maxCut = Math.max(24, Math.min(96, Math.round(params.resolution)));
    const gridW = aspect >= 1 ? maxCut : Math.max(12, Math.round(maxCut * aspect));
    const gridH = aspect >= 1 ? Math.max(12, Math.round(maxCut / aspect)) : maxCut;

    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = gridW;
    sampleCanvas.height = gridH;
    const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
    if (!sCtx) throw new Error('Canvas 2D context unavailable.');
    sCtx.drawImage(sourceCanvas, 0, 0, gridW, gridH);
    const rgba = sCtx.getImageData(0, 0, gridW, gridH).data;

    const arrays = buildAlphaExtrudeArrays(rgba, gridW, gridH, {
      depth: params.baseThickness + params.depth * 0.55,
      alphaThreshold: params.alphaThreshold,
      reliefStrength: 0,
      smoothing: params.smoothing,
      invert: params.invert,
      spanSize: 2.35,
    });

    if (arrays.positions.length === 0) {
      throw new Error('No opaque pixels detected above alpha threshold.');
    }

    const geo = meshArraysToGeometry(THREE, arrays);
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.44,
      metalness: 0.08,
      wireframe: params.wireframe,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = 'Logo_3D_Cutout';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // Default: Watertight Full-Color 3D Relief Slab (vertexColors: true + crisp CanvasTexture map)
  const maxRelief = Math.max(48, Math.min(220, Math.round(params.resolution)));
  const gridW = aspect >= 1 ? maxRelief : Math.max(24, Math.round(maxRelief * aspect));
  const gridH = aspect >= 1 ? Math.max(24, Math.round(maxRelief / aspect)) : maxRelief;

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = gridW;
  sampleCanvas.height = gridH;
  const sCtx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!sCtx) throw new Error('Canvas 2D context unavailable.');
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = 'high';
  sCtx.drawImage(sourceCanvas, 0, 0, gridW, gridH);
  const rgba = sCtx.getImageData(0, 0, gridW, gridH).data;

  const arrays = buildReliefSlabArrays(rgba, gridW, gridH, {
    depth: params.depth,
    baseThickness: params.baseThickness,
    smoothing: params.smoothing,
    invert: params.invert,
    spanSize: 2.4,
  });

  const geo = meshArraysToGeometry(THREE, arrays);

  // Bind crisp CanvasTexture so even subtle logo lines & textures remain razor sharp
  const texCanvas = document.createElement('canvas');
  const texScale = Math.min(1, 768 / Math.max(srcW, srcH));
  texCanvas.width = Math.max(1, Math.round(srcW * texScale));
  texCanvas.height = Math.max(1, Math.round(srcH * texScale));
  const tCtx = texCanvas.getContext('2d');
  if (tCtx) {
    // Composite transparent backgrounds cleanly onto matte obsidian so logo colors pop
    tCtx.fillStyle = '#0B111B';
    tCtx.fillRect(0, 0, texCanvas.width, texCanvas.height);
    tCtx.drawImage(sourceCanvas, 0, 0, texCanvas.width, texCanvas.height);
  }
  const colorTex = new THREE.CanvasTexture(texCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 4;
  colorTex.needsUpdate = true;

  // Use crisp CanvasTexture map with pure white vertex multiplier fallback or full vertexColors
  const mat = new THREE.MeshStandardMaterial({
    map: colorTex,
    vertexColors: false, // Keep texture map vibrant & un-darkened (GLB embeds map cleanly!)
    roughness: 0.58,
    metalness: 0.04,
    wireframe: params.wireframe,
  });

  // Also preserve vertexColors geometry attribute so STL/GLB consumers reading vertex color see full RGB
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'FullColor_3D_Relief_Slab';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Expands any Voxel InstancedMesh inside root into a plain merged colored BufferGeometry Mesh
 * so GLTFExporter, OBJExporter, and STLExporter output 100% of voxel cubes with baked RGB colors.
 */
export function prepareExportableSceneClone(
  THREE: typeof ThreeNS,
  sourceRoot: ThreeNS.Object3D
): { clone: ThreeNS.Group; cleanup: () => void } {
  const clone = new THREE.Group();
  const createdGeos: ThreeNS.BufferGeometry[] = [];
  const createdMats: ThreeNS.Material[] = [];

  sourceRoot.updateMatrixWorld(true);
  const rootInv = new THREE.Matrix4().copy(sourceRoot.matrixWorld).invert();

  sourceRoot.traverse((node) => {
    const asInst = node as ThreeNS.InstancedMesh;
    if (asInst.isInstancedMesh) {
      const baseGeo = asInst.geometry.index ? asInst.geometry.toNonIndexed() : asInst.geometry.clone();
      const basePos = baseGeo.getAttribute('position');
      const baseNorm = baseGeo.getAttribute('normal');
      const count = asInst.count;
      const vertPerInst = basePos.count;

      const mergedPos = new Float32Array(count * vertPerInst * 3);
      const mergedNorm = new Float32Array(count * vertPerInst * 3);
      const mergedCol = new Float32Array(count * vertPerInst * 3);

      const instMat = new THREE.Matrix4();
      const worldMat = new THREE.Matrix4();
      const normMat = new THREE.Matrix3();
      const tmpV = new THREE.Vector3();
      const tmpN = new THREE.Vector3();
      const tmpC = new THREE.Color(1, 1, 1);

      for (let i = 0; i < count; i++) {
        asInst.getMatrixAt(i, instMat);
        worldMat.copy(rootInv).multiply(asInst.matrixWorld).multiply(instMat);
        normMat.getNormalMatrix(worldMat);
        if (asInst.instanceColor) asInst.getColorAt(i, tmpC);

        const offset = i * vertPerInst * 3;
        for (let v = 0; v < vertPerInst; v++) {
          tmpV.fromBufferAttribute(basePos, v).applyMatrix4(worldMat);
          mergedPos[offset + v * 3] = tmpV.x;
          mergedPos[offset + v * 3 + 1] = tmpV.y;
          mergedPos[offset + v * 3 + 2] = tmpV.z;

          if (baseNorm) {
            tmpN.fromBufferAttribute(baseNorm, v).applyMatrix3(normMat).normalize();
            mergedNorm[offset + v * 3] = tmpN.x;
            mergedNorm[offset + v * 3 + 1] = tmpN.y;
            mergedNorm[offset + v * 3 + 2] = tmpN.z;
          }

          mergedCol[offset + v * 3] = tmpC.r;
          mergedCol[offset + v * 3 + 1] = tmpC.g;
          mergedCol[offset + v * 3 + 2] = tmpC.b;
        }
      }

      baseGeo.dispose();
      const merged = new THREE.BufferGeometry();
      merged.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
      merged.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
      merged.setAttribute('color', new THREE.BufferAttribute(mergedCol, 3));
      createdGeos.push(merged);

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.36,
        metalness: 0.12,
      });
      createdMats.push(mat);

      const bakedMesh = new THREE.Mesh(merged, mat);
      bakedMesh.name = 'Exported_Voxel_Mesh';
      clone.add(bakedMesh);
      return;
    }

    const asMesh = node as ThreeNS.Mesh;
    if (asMesh.isMesh) {
      const geo = asMesh.geometry.clone();
      const relMat = new THREE.Matrix4().copy(rootInv).multiply(asMesh.matrixWorld);
      geo.applyMatrix4(relMat);
      createdGeos.push(geo);
      const copyMesh = new THREE.Mesh(geo, asMesh.material);
      copyMesh.name = asMesh.name || 'Exported_Mesh';
      clone.add(copyMesh);
    }
  });

  return {
    clone,
    cleanup: () => {
      createdGeos.forEach((g) => g.dispose());
      createdMats.forEach((m) => m.dispose());
    },
  };
}

/**
 * Generates offline solid 3D extruded typography using Canvas glyph rendering +
 * Marching Squares contour/hole extraction + THREE.ExtrudeGeometry (zero external font URLs).
 */
export function buildText3DObject(
  THREE: typeof ThreeNS,
  params: Text3DBuildParams
): ThreeNS.Object3D {
  const cleanText = params.text.trim();
  if (!cleanText) throw new Error('Enter at least one visible character.');

  const fontSize = 112;
  const fontCss = getFontCssForText3D(params.font, fontSize);

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) throw new Error('Canvas context unavailable.');
  mCtx.font = fontCss;

  const chars = Array.from(cleanText);
  const trackingPx = params.letterSpacing * 18;
  let totalWidth = 0;
  const charWidths = chars.map((ch) => {
    const w = Math.max(mCtx.measureText(ch).width, ch === ' ' ? fontSize * 0.35 : fontSize * 0.25);
    totalWidth += w;
    return w;
  });
  totalWidth += Math.max(0, chars.length - 1) * trackingPx;

  const pad = 28;
  const canvasW = Math.min(1100, Math.max(120, Math.ceil(totalWidth + pad * 2)));
  const canvasH = Math.ceil(fontSize * 1.48 + pad * 2);

  // Downscale gently if text is super long so contour extraction stays instant (<150ms)
  const scaleFactor = canvasW > 680 ? 680 / canvasW : 1;
  const maskW = Math.max(80, Math.round(canvasW * scaleFactor));
  const maskH = Math.max(64, Math.round(canvasH * scaleFactor));

  const drawCanvas = document.createElement('canvas');
  drawCanvas.width = maskW;
  drawCanvas.height = maskH;
  const ctx = drawCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas context unavailable.');

  ctx.clearRect(0, 0, maskW, maskH);
  ctx.scale(scaleFactor, scaleFactor);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = fontCss;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  let cursorX = (canvasW - totalWidth) / 2;
  const baselineY = canvasH / 2 + fontSize * 0.04;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cursorX, baselineY);
    cursorX += charWidths[i] + trackingPx;
  }

  const rgba = ctx.getImageData(0, 0, maskW, maskH).data;
  const mask = new Uint8Array(maskW * maskH);
  for (let i = 0; i < maskW * maskH; i++) {
    mask[i] = rgba[i * 4 + 3] >= 110 ? 1 : 0;
  }

  const worldScale = 2.6 / Math.max(maskW * 0.72, 90);
  const contours = extractGlyphContoursFromMask(mask, maskW, maskH, {
    scale: worldScale,
    simplifyEpsilon: 0.5,
    smoothIterations: 2,
    minArea: 14,
  });

  if (contours.length === 0) {
    throw new Error('Could not trace glyph contours for that text.');
  }

  const shapes: ThreeNS.Shape[] = contours.map((c) => {
    const shape = new THREE.Shape();
    shape.moveTo(c.outer[0][0], c.outer[0][1]);
    for (let i = 1; i < c.outer.length; i++) {
      shape.lineTo(c.outer[i][0], c.outer[i][1]);
    }
    shape.closePath();

    for (const h of c.holes) {
      if (h.length < 3) continue;
      const holePath = new THREE.Path();
      holePath.moveTo(h[0][0], h[0][1]);
      for (let i = 1; i < h.length; i++) {
        holePath.lineTo(h[i][0], h[i][1]);
      }
      holePath.closePath();
      shape.holes.push(holePath);
    }
    return shape;
  });

  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth: Math.max(0.06, params.depth),
    bevelEnabled: params.bevelThickness > 0.002 && params.bevelSize > 0.002,
    bevelThickness: params.bevelThickness,
    bevelSize: params.bevelSize,
    bevelSegments: 5,
    curveSegments: 16,
  });

  // Center around Z = 0 before optional cylindrical arc bend
  geo.center();

  if (params.curvedArc || params.preset === 'arc') {
    const pos = geo.getAttribute('position') as ThreeNS.BufferAttribute;
    applyCurvedArcToPositions(pos.array as Float32Array, 2.35);
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  // Two-tone front cap & side extrusion materials based on preset
  let frontMat: ThreeNS.MeshStandardMaterial;
  let sideMat: ThreeNS.MeshStandardMaterial;

  if (params.preset === 'neon') {
    frontMat = new THREE.MeshStandardMaterial({
      color: params.frontColor,
      emissive: params.frontColor,
      emissiveIntensity: 0.68,
      roughness: 0.22,
      metalness: 0.12,
      wireframe: params.wireframe,
    });
    sideMat = new THREE.MeshStandardMaterial({
      color: params.sideColor,
      emissive: params.frontColor,
      emissiveIntensity: 0.22,
      roughness: 0.35,
      metalness: 0.78,
      wireframe: params.wireframe,
    });
  } else if (params.preset === 'gold') {
    frontMat = new THREE.MeshStandardMaterial({
      color: '#FBBF24',
      emissive: '#78350F',
      emissiveIntensity: 0.12,
      roughness: 0.16,
      metalness: 0.96,
      wireframe: params.wireframe,
    });
    sideMat = new THREE.MeshStandardMaterial({
      color: '#B45309',
      roughness: 0.28,
      metalness: 0.92,
      wireframe: params.wireframe,
    });
  } else {
    // Two-Tone / Curved Arc
    frontMat = new THREE.MeshStandardMaterial({
      color: params.frontColor,
      emissive: params.frontColor,
      emissiveIntensity: 0.15,
      roughness: 0.22,
      metalness: 0.55,
      wireframe: params.wireframe,
    });
    sideMat = new THREE.MeshStandardMaterial({
      color: params.sideColor,
      roughness: 0.32,
      metalness: 0.85,
      wireframe: params.wireframe,
    });
  }

  // ExtrudeGeometry uses material index 0 for front/back caps, 1 for side walls & bevels
  const mesh = new THREE.Mesh(geo, [frontMat, sideMat]);
  mesh.name = `Text3D_${cleanText.slice(0, 12).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.name = 'Extruded_3D_Text';
  group.add(mesh);
  return group;
}
