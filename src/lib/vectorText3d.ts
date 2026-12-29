import type * as ThreeNS from 'three';
import { applyCurvedArcToPositions, type Text3DPresetId } from './threeMeshBuilder';

export interface OpentypeTextParams {
  fontBuffer: ArrayBuffer;
  text: string;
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
 * Mode B — True Vector 3D Typography powered directly by opentype.js + THREE.ExtrudeGeometry.
 * Parses any local .TTF / .OTF / .WOFF font file completely offline into exact cubic/quadratic
 * Bezier THREE.Shape contours with razor-sharp curves (curveSegments: 16, bevelSegments: 5).
 */
export async function buildOpentypeVectorText3D(
  THREE: typeof ThreeNS,
  params: OpentypeTextParams
): Promise<ThreeNS.Group> {
  const cleanText = params.text.trim();
  if (!cleanText) throw new Error('Enter at least one visible character.');

  const opentype = await import('opentype.js');
  const font = opentype.parse(params.fontBuffer);

  const fontSize = 1.0;
  const tracking = params.letterSpacing * 0.16;
  const rawPath = font.getPath(cleanText, 0, 0, fontSize, {
    kerning: true,
    letterSpacing: tracking,
  });

  // Convert opentype path commands into Three.js ShapePath (+Y up!)
  const shapePath = new THREE.ShapePath();
  for (const cmd of rawPath.commands) {
    switch (cmd.type) {
      case 'M':
        shapePath.moveTo(cmd.x, -cmd.y);
        break;
      case 'L':
        shapePath.lineTo(cmd.x, -cmd.y);
        break;
      case 'Q':
        shapePath.quadraticCurveTo(cmd.x1, -cmd.y1, cmd.x, -cmd.y);
        break;
      case 'C':
        shapePath.bezierCurveTo(cmd.x1, -cmd.y1, cmd.x2, -cmd.y2, cmd.x, -cmd.y);
        break;
      case 'Z':
        shapePath.currentPath?.closePath();
        break;
    }
  }

  const shapes = shapePath.toShapes();
  if (shapes.length === 0) {
    throw new Error('Could not extract vector glyph outlines from font file.');
  }

  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth: Math.max(0.06, params.depth),
    bevelEnabled: params.bevelThickness > 0.002 && params.bevelSize > 0.002,
    bevelThickness: params.bevelThickness,
    bevelSize: params.bevelSize,
    bevelSegments: 5,
    curveSegments: 16,
  });

  geo.center();

  if (params.curvedArc || params.preset === 'arc') {
    const pos = geo.getAttribute('position') as ThreeNS.BufferAttribute;
    applyCurvedArcToPositions(pos.array as Float32Array, 2.35);
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }

  const [frontMat, sideMat] = createTextMaterials(THREE, params);
  const mesh = new THREE.Mesh(geo, [frontMat, sideMat]);
  mesh.name = `VectorText3D_${cleanText.slice(0, 12).replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const group = new THREE.Group();
  group.name = 'Opentype_Vector_Text3D';
  group.add(mesh);
  return group;
}

function createTextMaterials(
  THREE: typeof ThreeNS,
  params: Pick<OpentypeTextParams, 'preset' | 'frontColor' | 'sideColor' | 'wireframe'>
): [ThreeNS.MeshStandardMaterial, ThreeNS.MeshStandardMaterial] {
  if (params.preset === 'neon') {
    return [
      new THREE.MeshStandardMaterial({
        color: params.frontColor,
        emissive: params.frontColor,
        emissiveIntensity: 0.72,
        roughness: 0.2,
        metalness: 0.14,
        wireframe: params.wireframe,
      }),
      new THREE.MeshStandardMaterial({
        color: params.sideColor,
        emissive: params.frontColor,
        emissiveIntensity: 0.22,
        roughness: 0.34,
        metalness: 0.82,
        wireframe: params.wireframe,
      }),
    ];
  }
  if (params.preset === 'gold') {
    return [
      new THREE.MeshStandardMaterial({
        color: '#FBBF24',
        emissive: '#78350F',
        emissiveIntensity: 0.12,
        roughness: 0.14,
        metalness: 0.96,
        wireframe: params.wireframe,
      }),
      new THREE.MeshStandardMaterial({
        color: '#B45309',
        roughness: 0.26,
        metalness: 0.92,
        wireframe: params.wireframe,
      }),
    ];
  }
  return [
    new THREE.MeshStandardMaterial({
      color: params.frontColor,
      emissive: params.frontColor,
      emissiveIntensity: 0.16,
      roughness: 0.18,
      metalness: 0.48,
      wireframe: params.wireframe,
    }),
    new THREE.MeshStandardMaterial({
      color: params.sideColor,
      roughness: 0.28,
      metalness: 0.88,
      wireframe: params.wireframe,
    }),
  ];
}
