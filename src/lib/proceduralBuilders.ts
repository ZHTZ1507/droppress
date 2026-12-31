import type * as ThreeNS from 'three';
import type { ProceduralBlueprint } from './proceduralAssembler';

/**
 * Generates offline procedural PBR CanvasTextures (e.g., planet continents & bands)
 * with zero external asset URLs.
 */
function createPlanetTexture(
  THREE: typeof ThreeNS,
  primaryHex: string,
  secondaryHex: string,
  accentHex: string
): ThreeNS.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#E2E8F0');
    grad.addColorStop(0.16, primaryHex);
    grad.addColorStop(0.42, secondaryHex);
    grad.addColorStop(0.58, accentHex);
    grad.addColorStop(0.84, primaryHex);
    grad.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle atmospheric swirling bands
    for (let i = 0; i < 24; i++) {
      const y = (i / 24) * h;
      const bandH = 4 + (i % 4) * 5;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.14)';
      ctx.fillRect(0, y, w, bandH);
    }
    // Stylized storm eye + continents
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.ellipse(w * 0.62, h * 0.56, 44, 18, 0.15, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRingTexture(
  THREE: typeof ThreeNS,
  primaryHex: string,
  accentHex: string
): ThreeNS.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, size, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.18, primaryHex);
    grad.addColorStop(0.45, accentHex);
    grad.addColorStop(0.62, 'rgba(255,255,255,0.12)');
    grad.addColorStop(0.75, primaryHex);
    grad.addColorStop(0.95, accentHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, 32);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function enableShadows(obj: ThreeNS.Object3D): void {
  obj.traverse((n) => {
    const m = n as ThreeNS.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
}

export interface ProceduralBuildOptions {
  isSoftwareGl?: boolean;
}

/**
 * Builds rich, multi-part, PBR-shaded procedural 3D hero models from a parsed blueprint
 * using LatheGeometry, ExtrudeGeometry, TubeGeometry, and bevelled primitives.
 */
export function buildProceduralObject(
  THREE: typeof ThreeNS,
  blueprint: ProceduralBlueprint,
  options: ProceduralBuildOptions = {}
): ThreeNS.Group {
  const { kind, palette } = blueprint;
  const isSw = Boolean(options.isSoftwareGl);
  const group = new THREE.Group();
  group.name = `Procedural_${blueprint.label}`;

  const matPrimary = new THREE.MeshStandardMaterial({
    color: palette.primary,
    metalness: palette.metalness,
    roughness: palette.roughness,
  });
  const matSecondary = new THREE.MeshStandardMaterial({
    color: palette.secondary,
    metalness: Math.min(0.92, palette.metalness + 0.12),
    roughness: Math.max(0.15, palette.roughness + 0.06),
  });
  const matDark = new THREE.MeshStandardMaterial({
    color: palette.dark,
    metalness: 0.45,
    roughness: 0.42,
  });
  const matAccent = new THREE.MeshStandardMaterial({
    color: palette.accent,
    emissive: palette.accent,
    emissiveIntensity: Math.max(0.45, palette.emissiveIntensity),
    metalness: 0.25,
    roughness: 0.2,
  });
  const matGlass = isSw
    ? new THREE.MeshStandardMaterial({
        color: '#38BDF8',
        metalness: 0.22,
        roughness: 0.12,
        transparent: true,
        opacity: 0.55,
      })
    : new THREE.MeshPhysicalMaterial({
        color: '#0EA5E9',
        metalness: 0.1,
        roughness: 0.06,
        transmission: 0.52,
        thickness: 0.5,
        ior: 1.5,
        clearcoat: 1,
      });

  switch (kind) {
    case 'jet': {
      // Sleek sculpted fuselage via LatheGeometry
      const hullPts = [
        new THREE.Vector2(0.01, 1.55),
        new THREE.Vector2(0.14, 1.2),
        new THREE.Vector2(0.28, 0.55),
        new THREE.Vector2(0.32, -0.35),
        new THREE.Vector2(0.28, -1.0),
        new THREE.Vector2(0.19, -1.2),
        new THREE.Vector2(0.01, -1.2),
      ];
      const hullGeo = new THREE.LatheGeometry(hullPts, 28);
      hullGeo.rotateX(Math.PI / 2);
      const hull = new THREE.Mesh(hullGeo, matPrimary);
      group.add(hull);

      // Swept delta wings (ExtrudeGeometry)
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0.45);
      wingShape.lineTo(1.38, -0.78);
      wingShape.lineTo(1.32, -1.06);
      wingShape.lineTo(0.24, -0.76);
      wingShape.lineTo(-0.24, -0.76);
      wingShape.lineTo(-1.32, -1.06);
      wingShape.lineTo(-1.38, -0.78);
      wingShape.closePath();
      const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
        depth: 0.07,
        bevelEnabled: true,
        bevelSize: 0.025,
        bevelThickness: 0.02,
        bevelSegments: 2,
      });
      wingGeo.rotateX(Math.PI / 2);
      const wings = new THREE.Mesh(wingGeo, matSecondary);
      wings.position.y = -0.02;
      group.add(wings);

      // Canopy glass dome
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.21, 24, 18), matGlass);
      canopy.scale.set(0.85, 0.68, 2.15);
      canopy.position.set(0, 0.24, 0.34);
      group.add(canopy);

      // Twin angled tail fins
      const finShape = new THREE.Shape();
      finShape.moveTo(0, 0);
      finShape.lineTo(0.45, 0);
      finShape.lineTo(0.08, 0.62);
      finShape.lineTo(-0.18, 0.62);
      finShape.closePath();
      const finGeo = new THREE.ExtrudeGeometry(finShape, {
        depth: 0.04,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 2,
      });
      finGeo.rotateY(Math.PI / 2);
      for (const sx of [-0.26, 0.26]) {
        const fin = new THREE.Mesh(finGeo, matSecondary);
        fin.position.set(sx, 0.14, -0.76);
        fin.rotation.z = sx < 0 ? 0.35 : -0.35;
        group.add(fin);
      }

      // Twin glowing afterburners
      for (const sx of [-0.24, 0.24]) {
        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.38, 24), matDark);
        nozzle.rotation.x = Math.PI / 2;
        nozzle.position.set(sx, -0.02, -1.16);
        group.add(nozzle);

        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.04, 0.42, 20), matAccent);
        core.rotation.x = Math.PI / 2;
        core.position.set(sx, -0.02, -1.46);
        group.add(core);
      }
      group.rotation.y = -0.35;
      group.position.y = 0.6;
      break;
    }

    case 'sword': {
      // Tapered beveled blade (ExtrudeGeometry)
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, 1.85);
      bladeShape.lineTo(0.11, 1.48);
      bladeShape.lineTo(0.14, 0);
      bladeShape.lineTo(-0.14, 0);
      bladeShape.lineTo(-0.11, 1.48);
      bladeShape.closePath();
      const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.045,
        bevelEnabled: true,
        bevelSize: 0.032,
        bevelThickness: 0.032,
        bevelSegments: 2,
      });
      bladeGeo.translate(0, 0, -0.0225);
      const blade = new THREE.Mesh(bladeGeo, matPrimary);
      group.add(blade);

      // Glowing energy fuller line down blade center
      const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.032, 1.32, 0.115), matAccent);
      fuller.position.set(0, 0.72, 0);
      group.add(fuller);

      // Sculpted crossguard
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.12, 0.18), matSecondary);
      guard.position.y = -0.04;
      group.add(guard);
      for (const sx of [-0.42, 0.42]) {
        const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), matSecondary);
        tip.position.set(sx, -0.02, 0);
        group.add(tip);
      }

      // Wrapped handle via LatheGeometry
      const gripPts = [
        new THREE.Vector2(0.068, -0.1),
        new THREE.Vector2(0.08, -0.22),
        new THREE.Vector2(0.068, -0.34),
        new THREE.Vector2(0.08, -0.46),
        new THREE.Vector2(0.068, -0.58),
        new THREE.Vector2(0.075, -0.68),
      ];
      const grip = new THREE.Mesh(new THREE.LatheGeometry(gripPts, 24), matDark);
      group.add(grip);

      // Pommel + glowing jewel
      const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), matSecondary);
      pommel.position.y = -0.78;
      group.add(pommel);
      const jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), matAccent);
      jewel.position.set(0, -0.78, 0.08);
      group.add(jewel);
      group.rotation.z = -0.28;
      group.position.y = 0.85;
      break;
    }

    case 'car': {
      // Sculpted coupe side silhouette extruded symmetrically
      const carShape = new THREE.Shape();
      carShape.moveTo(-1.35, 0.18);
      carShape.lineTo(-1.38, 0.56);
      carShape.lineTo(-1.12, 0.68);
      carShape.lineTo(-0.56, 0.72);
      carShape.lineTo(-0.14, 1.05);
      carShape.lineTo(0.45, 1.05);
      carShape.lineTo(0.92, 0.66);
      carShape.lineTo(1.36, 0.52);
      carShape.lineTo(1.42, 0.18);
      carShape.closePath();

      const bodyGeo = new THREE.ExtrudeGeometry(carShape, {
        depth: 1.06,
        bevelEnabled: true,
        bevelSize: 0.09,
        bevelThickness: 0.09,
        bevelSegments: 4,
      });
      bodyGeo.translate(0, 0, -0.53);
      const body = new THREE.Mesh(bodyGeo, matPrimary);
      group.add(body);

      // Tinted cabin canopy wrapping cleanly past body bevels
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.34, 1.24), matGlass);
      cabin.position.set(0.14, 0.89, 0);
      group.add(cabin);

      // Rear aerodynamic wing spoiler
      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 1.18), matDark);
      spoiler.position.set(-1.18, 0.92, 0);
      spoiler.rotation.z = 0.14;
      group.add(spoiler);
      for (const sz of [-0.36, 0.36]) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.06), matDark);
        strut.position.set(-1.14, 0.79, sz);
        group.add(strut);
      }

      // 4 Detailed wheels (tire + metallic rim)
      const tireGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.24, 28);
      tireGeo.rotateX(Math.PI / 2);
      const rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.26, 16);
      rimGeo.rotateX(Math.PI / 2);
      for (const [wx, wz] of [
        [-0.82, 0.62],
        [-0.82, -0.62],
        [0.86, 0.62],
        [0.86, -0.62],
      ]) {
        const tire = new THREE.Mesh(tireGeo, matDark);
        tire.position.set(wx, 0.32, wz);
        group.add(tire);
        const rim = new THREE.Mesh(rimGeo, matSecondary);
        rim.position.set(wx, 0.32, wz);
        group.add(rim);
      }

      // Glowing LED headlights & taillight bar
      for (const sz of [-0.34, 0.34]) {
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.26), matAccent);
        head.position.set(1.46, 0.44, sz);
        group.add(head);
      }
      const tailMat = new THREE.MeshStandardMaterial({
        color: '#EF4444',
        emissive: '#EF4444',
        emissiveIntensity: 1.35,
      });
      const tailBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.98), tailMat);
      tailBar.position.set(-1.46, 0.5, 0);
      group.add(tailBar);
      break;
    }

    case 'robot': {
      // Torso + reactor core
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.96, 0.54), matPrimary);
      torso.position.y = 1.25;
      group.add(torso);
      const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 24), matAccent);
      chest.rotation.x = Math.PI / 2;
      chest.position.set(0, 1.34, 0.28);
      group.add(chest);

      // Head + visor + antenna
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.18, 18), matSecondary);
      neck.position.y = 1.82;
      group.add(neck);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.48), matPrimary);
      head.position.y = 2.12;
      group.add(head);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.06), matDark);
      visor.position.set(0, 2.15, 0.24);
      group.add(visor);
      for (const ex of [-0.14, 0.14]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), matAccent);
        eye.position.set(ex, 2.15, 0.26);
        group.add(eye);
      }
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 12), matSecondary);
      ant.position.set(0.24, 2.48, 0);
      group.add(ant);
      const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 12), matAccent);
      antTip.position.set(0.24, 2.66, 0);
      group.add(antTip);

      // Shoulders + Arms
      for (const sx of [-1, 1]) {
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 14), matSecondary);
        pauldron.position.set(sx * 0.56, 1.6, 0);
        group.add(pauldron);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.095, 0.72, 16), matPrimary);
        arm.position.set(sx * 0.62, 1.18, 0);
        arm.rotation.z = sx * 0.14;
        group.add(arm);
        const hand = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), matDark);
        hand.position.set(sx * 0.67, 0.78, 0);
        group.add(hand);

        // Legs + Boots
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.28), matSecondary);
        leg.position.set(sx * 0.24, 0.44, 0);
        group.add(leg);
        const boot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.18, 0.42), matDark);
        boot.position.set(sx * 0.24, 0.09, 0.06);
        group.add(boot);
      }
      break;
    }

    case 'house': {
      // Base foundation + cozy cottage walls
      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.16, 1.85), matDark);
      slab.position.y = 0.08;
      group.add(slab);
      const walls = new THREE.Mesh(new THREE.BoxGeometry(1.78, 1.12, 1.48), matPrimary);
      walls.position.y = 0.72;
      group.add(walls);

      // Pitched gable roof (ExtrudeGeometry)
      const roofShape = new THREE.Shape();
      roofShape.moveTo(-1.12, 0);
      roofShape.lineTo(1.12, 0);
      roofShape.lineTo(0, 0.88);
      roofShape.closePath();
      const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
        depth: 1.72,
        bevelEnabled: true,
        bevelSize: 0.04,
        bevelThickness: 0.04,
        bevelSegments: 2,
      });
      roofGeo.translate(0, 0, -0.86);
      const roof = new THREE.Mesh(roofGeo, matSecondary);
      roof.position.y = 1.26;
      group.add(roof);

      // Chimney
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.68, 0.28), matDark);
      chimney.position.set(0.54, 1.82, -0.32);
      group.add(chimney);

      // Front door & glowing warm windows
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.64, 0.08), matDark);
      door.position.set(0, 0.48, 0.75);
      group.add(door);
      const winMat = new THREE.MeshStandardMaterial({
        color: '#FDE68A',
        emissive: '#F59E0B',
        emissiveIntensity: 0.85,
        roughness: 0.2,
      });
      for (const wx of [-0.52, 0.52]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.07), winMat);
        win.position.set(wx, 0.8, 0.75);
        group.add(win);
      }
      break;
    }

    case 'tree': {
      // Stone moss mound
      const mound = new THREE.Mesh(
        new THREE.CylinderGeometry(0.78, 0.96, 0.16, 18),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.88 })
      );
      mound.position.y = 0.08;
      group.add(mound);

      // Organic curved trunk via TubeGeometry
      const trunkCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.12, 0),
        new THREE.Vector3(0.08, 0.55, 0.04),
        new THREE.Vector3(-0.04, 1.05, -0.02),
        new THREE.Vector3(0, 1.48, 0),
      ]);
      const trunkGeo = new THREE.TubeGeometry(trunkCurve, 20, 0.16, 14, false);
      const trunkMat = new THREE.MeshStandardMaterial({ color: palette.secondary, roughness: 0.88 });
      group.add(new THREE.Mesh(trunkGeo, trunkMat));

      // Layered stylized evergreen pine tiers
      const foliageTiers: [number, number, number][] = [
        [0.98, 0.92, 1.15],
        [0.78, 0.84, 1.65],
        [0.54, 0.76, 2.12],
      ];
      foliageTiers.forEach(([r, h, y], i) => {
        const tierMat = new THREE.MeshStandardMaterial({
          color: i === 2 ? palette.accent : palette.primary,
          roughness: 0.78,
          metalness: 0.04,
        });
        const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9), tierMat);
        cone.position.y = y;
        cone.rotation.y = i * 0.4;
        group.add(cone);
      });
      break;
    }

    case 'planet': {
      const planetTex = createPlanetTexture(THREE, palette.primary, palette.secondary, palette.accent);
      const globeMat = new THREE.MeshStandardMaterial({
        map: planetTex,
        roughness: 0.58,
        metalness: 0.08,
      });
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.92, 48, 36), globeMat);
      globe.position.y = 1.15;
      group.add(globe);

      const ringTex = createRingTexture(THREE, palette.accent, palette.primary);
      const ringGeo = new THREE.RingGeometry(1.2, 1.85, 72);
      // Remap UVs radially so gradient bands circle cleanly
      const pos = ringGeo.getAttribute('position');
      const uv = ringGeo.getAttribute('uv');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const r = Math.hypot(x, y);
        uv.setXY(i, (r - 1.2) / (1.85 - 1.2), 0.5);
      }
      uv.needsUpdate = true;
      const ringMat = new THREE.MeshStandardMaterial({
        map: ringTex,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        roughness: 0.4,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 1.15;
      ring.rotation.x = Math.PI / 2 - 0.34;
      ring.rotation.y = 0.22;
      group.add(ring);

      // Orbiting moon cleanly outside planetary ring
      const moon = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 24, 18),
        new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.82 })
      );
      moon.position.set(1.78, 1.84, 0.72);
      group.add(moon);
      break;
    }

    case 'crystal': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 1.02, 0.28, 7), matDark);
      base.position.y = 0.14;
      group.add(base);

      const crystalMat = isSw
        ? new THREE.MeshStandardMaterial({
            color: palette.primary,
            emissive: palette.accent,
            emissiveIntensity: 0.38,
            metalness: 0.28,
            roughness: 0.12,
            transparent: true,
            opacity: 0.78,
          })
        : new THREE.MeshPhysicalMaterial({
            color: palette.primary,
            emissive: palette.accent,
            emissiveIntensity: 0.32,
            metalness: 0.18,
            roughness: 0.08,
            transmission: 0.58,
            thickness: 0.8,
            ior: 1.54,
            clearcoat: 1,
          });

      const shards: [number, number, number, number, number, number, number][] = [
        [0, 1.12, 0, 0.36, 1.95, 0, 0],
        [-0.44, 0.78, 0.22, 0.24, 1.32, 0.28, 0.36],
        [0.46, 0.82, -0.18, 0.26, 1.44, -0.22, -0.34],
        [0.14, 0.65, 0.42, 0.2, 1.08, 0.4, -0.1],
        [-0.22, 0.62, -0.44, 0.18, 0.96, -0.38, 0.18],
      ];
      for (const [x, y, z, r, h, rx, rz] of shards) {
        const shard = new THREE.Group();
        const body = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r, h * 0.72, 6), crystalMat);
        shard.add(body);
        const apex = new THREE.Mesh(new THREE.ConeGeometry(r * 0.72, h * 0.38, 6), crystalMat);
        apex.position.y = h * 0.55;
        shard.add(apex);
        shard.position.set(x, y, z);
        shard.rotation.set(rx, Math.random() * 0.6, rz);
        group.add(shard);
      }
      break;
    }

    case 'headphones': {
      // Smooth arched headband via TubeGeometry
      const archCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.96, 1.05, 0),
        new THREE.Vector3(-0.88, 1.78, 0),
        new THREE.Vector3(0, 2.2, 0),
        new THREE.Vector3(0.88, 1.78, 0),
        new THREE.Vector3(0.96, 1.05, 0),
      ]);
      const arch = new THREE.Mesh(new THREE.TubeGeometry(archCurve, 44, 0.12, 16, false), matPrimary);
      group.add(arch);

      for (const sx of [-1, 1]) {
        // Metallic swivel yoke
        const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.42, 16), matSecondary);
        yoke.position.set(sx * 0.96, 0.92, 0);
        group.add(yoke);

        // Outer shell
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.38, 0.28, 32), matPrimary);
        cup.rotation.z = Math.PI / 2;
        cup.position.set(sx * 0.84, 0.66, 0);
        group.add(cup);

        // Glowing accent ring
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 14, 48), matAccent);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(sx * 0.985, 0.66, 0);
        group.add(ring);

        // Plush memory-foam ear cushion
        const pad = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.14, 20, 36), matDark);
        pad.rotation.y = Math.PI / 2;
        pad.position.set(sx * 0.66, 0.66, 0);
        group.add(pad);
      }
      break;
    }

    case 'trophy': {
      // Stepped obsidian pedestal + gold collar
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.38, 1.18), matDark);
      plinth.position.y = 0.19;
      group.add(plinth);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 0.24, 32), matSecondary);
      collar.position.y = 0.5;
      group.add(collar);

      // Sculpted chalice cup via LatheGeometry
      const cupPts = [
        new THREE.Vector2(0.01, 0.62),
        new THREE.Vector2(0.18, 0.62),
        new THREE.Vector2(0.12, 0.98),
        new THREE.Vector2(0.32, 1.15),
        new THREE.Vector2(0.58, 1.56),
        new THREE.Vector2(0.68, 2.08),
        new THREE.Vector2(0.62, 2.12),
        new THREE.Vector2(0.52, 1.62),
        new THREE.Vector2(0.24, 1.24),
        new THREE.Vector2(0.01, 1.22),
      ];
      const cup = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 40), matPrimary);
      group.add(cup);

      // Twin sweeping handles via TubeGeometry
      for (const sx of [-1, 1]) {
        const handleCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(sx * 0.64, 1.98, 0),
          new THREE.Vector3(sx * 1.04, 1.88, 0),
          new THREE.Vector3(sx * 0.98, 1.38, 0),
          new THREE.Vector3(sx * 0.42, 1.26, 0),
        ]);
        const handle = new THREE.Mesh(
          new THREE.TubeGeometry(handleCurve, 28, 0.055, 14, false),
          matPrimary
        );
        group.add(handle);
      }

      // Floating glowing champion star gem
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), matAccent);
      star.position.y = 2.42;
      group.add(star);
      break;
    }

    case 'drone': {
      // Stealth quadcopter core chassis
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 1.15), matPrimary);
      body.position.y = 0.68;
      group.add(body);
      const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 18), matSecondary);
      canopy.scale.set(1.05, 0.42, 1.25);
      canopy.position.set(0, 0.82, 0.04);
      group.add(canopy);
      // Forward gimbal sensor eye
      const gimbal = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.2, 20), matDark);
      gimbal.rotation.x = Math.PI / 2;
      gimbal.position.set(0, 0.56, 0.58);
      group.add(gimbal);
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 16), matAccent);
      lens.position.set(0, 0.56, 0.67);
      group.add(lens);
      // 4 angled arms + rotor shrouds + blades + nav LEDs
      const armAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
      for (const a of armAngles) {
        const dx = Math.cos(a);
        const dz = Math.sin(a);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 1.02), matSecondary);
        arm.position.set(dx * 0.72, 0.7, dz * 0.72);
        arm.rotation.y = -a + Math.PI / 2;
        group.add(arm);
        const shroud = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.036, 12, 32), matPrimary);
        shroud.rotation.x = Math.PI / 2;
        shroud.position.set(dx * 1.12, 0.76, dz * 1.12);
        group.add(shroud);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.14, 16), matDark);
        hub.position.set(dx * 1.12, 0.76, dz * 1.12);
        group.add(hub);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.02, 0.06), matDark);
        blade.position.set(dx * 1.12, 0.82, dz * 1.12);
        blade.rotation.y = a * 1.7;
        group.add(blade);
        const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 12), matAccent);
        led.position.set(dx * 1.12, 0.66, dz * 1.12);
        group.add(led);
      }
      // Low-profile twin landing skids
      for (const sx of [-0.46, 0.46]) {
        const skid = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.96, 10), matDark);
        skid.rotation.x = Math.PI / 2;
        skid.position.set(sx, 0.24, 0);
        group.add(skid);
        for (const sz of [-0.28, 0.28]) {
          const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.44, 10), matSecondary);
          strut.position.set(sx, 0.45, sz);
          group.add(strut);
        }
      }
      break;
    }

    case 'helmet': {
      // Sculpted futuristic visor helmet shell
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.84, 40, 32), matPrimary);
      dome.scale.set(0.94, 1.04, 1.06);
      dome.position.set(0, 1.06, 0);
      group.add(dome);
      // Curved aerodynamic crest fin hugging the dome contour
      const crest = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.065, 14, 40, Math.PI * 0.72), matSecondary);
      crest.rotation.y = Math.PI / 2;
      crest.rotation.z = Math.PI * 0.14;
      crest.scale.set(1.06, 1.02, 0.9);
      crest.position.set(0, 1.08, -0.02);
      group.add(crest);
      // Dark outer visor frame
      const visorFrame = new THREE.Mesh(
        new THREE.SphereGeometry(0.845, 36, 20, Math.PI * 0.14, Math.PI * 0.72, Math.PI * 0.34, Math.PI * 0.27),
        matDark
      );
      visorFrame.scale.set(0.96, 1.03, 1.09);
      visorFrame.position.set(0, 1.05, 0.02);
      group.add(visorFrame);
      // Sleek recessed glowing curved visor shield
      const visor = new THREE.Mesh(
        new THREE.SphereGeometry(0.855, 36, 20, Math.PI * 0.17, Math.PI * 0.66, Math.PI * 0.37, Math.PI * 0.21),
        matAccent
      );
      visor.scale.set(0.955, 1.02, 1.09);
      visor.position.set(0, 1.05, 0.03);
      group.add(visor);
      // Beveled armored chin guard
      const chinShape = new THREE.Shape();
      chinShape.moveTo(-0.48, 0.22);
      chinShape.lineTo(0.48, 0.22);
      chinShape.lineTo(0.56, 0.0);
      chinShape.lineTo(0.28, -0.18);
      chinShape.lineTo(-0.28, -0.18);
      chinShape.lineTo(-0.56, 0.0);
      chinShape.closePath();
      const chinGeo = new THREE.ExtrudeGeometry(chinShape, {
        depth: 0.42,
        bevelEnabled: true,
        bevelSize: 0.05,
        bevelThickness: 0.05,
        bevelSegments: 3,
      });
      chinGeo.translate(0, 0, -0.21);
      const chin = new THREE.Mesh(chinGeo, matSecondary);
      chin.position.set(0, 0.48, 0.42);
      chin.rotation.x = 0.22;
      group.add(chin);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.11, 16, 36), matDark);
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.22, -0.06);
      group.add(collar);
      // Side comm pods
      for (const sx of [-0.79, 0.79]) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.15, 24), matDark);
        pod.rotation.z = Math.PI / 2;
        pod.position.set(sx, 0.98, -0.04);
        group.add(pod);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.024, 12, 28), matAccent);
        ring.rotation.y = Math.PI / 2;
        ring.position.set(sx + Math.sign(sx) * 0.075, 0.98, -0.04);
        group.add(ring);
      }
      break;
    }

    case 'sculpture':
    default: {
      // Architectural prism monument in the user's requested color palette
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.12, 0.24, 8), matDark);
      base.position.y = 0.12;
      group.add(base);
      const torus1 = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.05, 16, 64), matSecondary);
      torus1.position.y = 1.25;
      torus1.rotation.set(0.4, 0.2, 0.25);
      group.add(torus1);
      const torus2 = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.036, 16, 64), matAccent);
      torus2.position.y = 1.25;
      torus2.rotation.set(-0.5, 0.6, 0.1);
      group.add(torus2);
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.54, 1), matPrimary);
      core.position.y = 1.25;
      group.add(core);
      break;
    }
  }

  enableShadows(group);
  return group;
}
