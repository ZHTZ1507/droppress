/**
 * Memory-cached 2x Retina HTML5 Canvas studio product renderer for DropPress.
 *
 * Generates photorealistic-style matte-black & brushed-aluminum wireless studio
 * headphones completely in-browser with zero external image URLs.
 * Results are cached in memory as data URLs / offscreen canvases so repeat draws
 * render in under 10ms.
 */

export interface StudioHeadphonesAssets {
  beforeUrl: string;
  afterUrl: string;
  width: number;
  height: number;
}

const CANVAS_W = 880;
const CANVAS_H = 440; // 2x Retina for a ~440x220 display slot

let cachedAssets: StudioHeadphonesAssets | null = null;

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawStudioBokehBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  // Deep rich indigo-teal editorial studio sweep
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#0f172a');
  base.addColorStop(0.32, '#1e293b');
  base.addColorStop(0.65, '#0c4a6e');
  base.addColorStop(1, '#312e81');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Warm key-light & cool rim-light studio pools
  const warmGlow = ctx.createRadialGradient(w * 0.22, h * 0.24, 18, w * 0.22, h * 0.24, 340);
  warmGlow.addColorStop(0, 'rgba(251, 191, 36, 0.52)');
  warmGlow.addColorStop(0.42, 'rgba(244, 114, 182, 0.24)');
  warmGlow.addColorStop(1, 'rgba(244, 114, 182, 0)');
  ctx.fillStyle = warmGlow;
  ctx.fillRect(0, 0, w, h);

  const cyanGlow = ctx.createRadialGradient(w * 0.8, h * 0.22, 14, w * 0.8, h * 0.22, 320);
  cyanGlow.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
  cyanGlow.addColorStop(0.5, 'rgba(14, 165, 233, 0.16)');
  cyanGlow.addColorStop(1, 'rgba(14, 165, 233, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, w, h);

  // Soft photographic bokeh orbs & floating dust particles
  const rand = seededRand(4207);
  for (let i = 0; i < 24; i++) {
    const bx = rand() * w;
    const by = rand() * (h * 0.82);
    const br = 12 + rand() * 44;
    const hue = i % 3 === 0 ? '251, 191, 36' : i % 3 === 1 ? '56, 189, 248' : '192, 132, 252';
    const alpha = 0.06 + rand() * 0.13;
    const g = ctx.createRadialGradient(bx, by, br * 0.1, bx, by, br);
    g.addColorStop(0, `rgba(${hue}, ${alpha * 1.4})`);
    g.addColorStop(0.7, `rgba(${hue}, ${alpha * 0.5})`);
    g.addColorStop(1, `rgba(${hue}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // Glossy studio horizon & warm floor plane
  const floorY = h * 0.78;
  const floorGrad = ctx.createLinearGradient(0, floorY, 0, h);
  floorGrad.addColorStop(0, 'rgba(15, 23, 42, 0.78)');
  floorGrad.addColorStop(0.25, 'rgba(15, 23, 42, 0.92)');
  floorGrad.addColorStop(1, '#090d16');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, floorY, w, h - floorY);

  // Crisp horizon rim highlight
  const horizonLine = ctx.createLinearGradient(w * 0.1, floorY, w * 0.9, floorY);
  horizonLine.addColorStop(0, 'rgba(251, 191, 36, 0)');
  horizonLine.addColorStop(0.35, 'rgba(251, 191, 36, 0.32)');
  horizonLine.addColorStop(0.65, 'rgba(56, 189, 248, 0.36)');
  horizonLine.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = horizonLine;
  ctx.fillRect(0, floorY, w, 2);

  // Warm ambient floor reflection pool under product
  const pool = ctx.createRadialGradient(w / 2, floorY + 26, 20, w / 2, floorY + 26, 240);
  pool.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
  pool.addColorStop(0.5, 'rgba(251, 191, 36, 0.12)');
  pool.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.ellipse(w / 2, floorY + 26, 240, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle floating studio light specks
  for (let i = 0; i < 36; i++) {
    const px = rand() * w;
    const py = rand() * floorY;
    const pr = 1 + rand() * 2.2;
    ctx.fillStyle = `rgba(255,255,255,${0.18 + rand() * 0.35})`;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHeadphonesProduct(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  withFloorShadow: boolean
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Ambient occlusion contact shadow on the studio surface
  if (withFloorShadow) {
    const ao = ctx.createRadialGradient(0, 146, 14, 0, 146, 195);
    ao.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
    ao.addColorStop(0.5, 'rgba(0, 0, 0, 0.32)');
    ao.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = ao;
    ctx.beginPath();
    ctx.ellipse(0, 148, 195, 28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Slight editorial tilt for dynamic 3D hero feel
  ctx.rotate(-0.08);

  // --- 1. Outer Padded Leather Headband Arch ---
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 42;
  const bandOuterGrad = ctx.createLinearGradient(-150, -160, 150, -40);
  bandOuterGrad.addColorStop(0, '#0f141c');
  bandOuterGrad.addColorStop(0.28, '#2b3342');
  bandOuterGrad.addColorStop(0.5, '#171c26');
  bandOuterGrad.addColorStop(0.75, '#3b4456');
  bandOuterGrad.addColorStop(1, '#0b0e14');
  ctx.strokeStyle = bandOuterGrad;
  ctx.beginPath();
  ctx.arc(0, 4, 142, Math.PI * 1.07, Math.PI * 1.93);
  ctx.stroke();

  // Top studio specular rim highlight on headband
  ctx.lineWidth = 4.5;
  const rimGrad = ctx.createLinearGradient(-120, -140, 120, -140);
  rimGrad.addColorStop(0, 'rgba(255,255,255,0)');
  rimGrad.addColorStop(0.28, 'rgba(251, 191, 36, 0.52)');
  rimGrad.addColorStop(0.52, 'rgba(255, 255, 255, 0.78)');
  rimGrad.addColorStop(0.78, 'rgba(56, 189, 248, 0.65)');
  rimGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.strokeStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(0, 4, 161, Math.PI * 1.14, Math.PI * 1.86);
  ctx.stroke();

  // Subtle stitched cushion inner arch
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#090c12';
  ctx.beginPath();
  ctx.arc(0, 6, 122, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();

  ctx.setLineDash([4, 5]);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.beginPath();
  ctx.arc(0, 6, 118, Math.PI * 1.16, Math.PI * 1.84);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // --- 2. Brushed-Aluminum Telescoping Arms ---
  const drawArm = (side: -1 | 1) => {
    ctx.save();
    ctx.translate(side * 136, -24);
    ctx.rotate(side * -0.14);

    // Metallic stem
    const stemGrad = ctx.createLinearGradient(-9, 0, 9, 0);
    stemGrad.addColorStop(0, '#475569');
    stemGrad.addColorStop(0.32, '#e2e8f0');
    stemGrad.addColorStop(0.55, '#94a3b8');
    stemGrad.addColorStop(0.82, '#cbd5e1');
    stemGrad.addColorStop(1, '#334155');
    ctx.fillStyle = stemGrad;
    drawRoundedRect(ctx, -8, -32, 16, 86, 6);
    ctx.fill();

    // Brushed collar ring
    ctx.fillStyle = '#1e293b';
    drawRoundedRect(ctx, -11, -34, 22, 16, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(-9, -31, 18, 2);

    // Pivot yoke
    ctx.strokeStyle = stemGrad;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(0, 44);
    ctx.quadraticCurveTo(side * 22, 54, side * 14, 90);
    ctx.stroke();

    ctx.restore();
  };
  drawArm(-1);
  drawArm(1);

  // --- 3. Sculpted Ear Cushions & Anodized Aluminum Earcups ---
  const drawEarcup = (side: -1 | 1) => {
    ctx.save();
    ctx.translate(side * 118, 72);
    ctx.rotate(side * 0.14);

    // Soft memory-foam inner cushion
    const cushionGrad = ctx.createRadialGradient(side * -22, 0, 8, side * -12, 0, 72);
    cushionGrad.addColorStop(0, '#07090e');
    cushionGrad.addColorStop(0.58, '#1e2430');
    cushionGrad.addColorStop(0.88, '#10141d');
    cushionGrad.addColorStop(1, '#2f3748');
    ctx.fillStyle = cushionGrad;
    ctx.beginPath();
    ctx.ellipse(side * -14, 0, 38, 66, 0, 0, Math.PI * 2);
    ctx.fill();

    // Brushed outer metallic trim ring
    const ringGrad = ctx.createLinearGradient(-44, -68, 44, 68);
    ringGrad.addColorStop(0, '#cbd5e1');
    ringGrad.addColorStop(0.3, '#64748b');
    ringGrad.addColorStop(0.55, '#f1f5f9');
    ringGrad.addColorStop(0.85, '#334155');
    ringGrad.addColorStop(1, '#94a3b8');
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(side * 14, 0, 34, 62, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Matte-black sculpted aluminum shell
    const shellGrad = ctx.createLinearGradient(-28, -62, 46, 62);
    shellGrad.addColorStop(0, '#334155');
    shellGrad.addColorStop(0.28, '#171d29');
    shellGrad.addColorStop(0.6, '#0b0f17');
    shellGrad.addColorStop(1, '#262f40');
    ctx.fillStyle = shellGrad;
    ctx.beginPath();
    ctx.ellipse(side * 14, 0, 32, 60, 0, 0, Math.PI * 2);
    ctx.fill();

    // Concentric machined acoustic face highlight
    const faceGrad = ctx.createRadialGradient(side * 18, -16, 4, side * 14, 0, 50);
    faceGrad.addColorStop(0, 'rgba(255,255,255,0.28)');
    faceGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.14)');
    faceGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.ellipse(side * 16, 0, 26, 52, 0, 0, Math.PI * 2);
    ctx.fill();

    // Micro acoustic grille dots
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    for (let r = -22; r <= 22; r += 8) {
      for (let c = -10; c <= 10; c += 6) {
        if ((r * r) / 520 + (c * c) / 140 <= 1) {
          ctx.beginPath();
          ctx.arc(side * 16 + c, r, 1.05, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Fine rim light along outer edge matching studio lighting
    ctx.strokeStyle =
      side === -1 ? 'rgba(251, 191, 36, 0.65)' : 'rgba(56, 189, 248, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(
      side * 14,
      0,
      33,
      61,
      0,
      side === -1 ? Math.PI * 0.68 : -Math.PI * 0.34,
      side === -1 ? Math.PI * 1.32 : Math.PI * 0.34
    );
    ctx.stroke();

    // Subtle anodized crown knob on right cup
    if (side === 1) {
      const knobGrad = ctx.createLinearGradient(34, -44, 48, -32);
      knobGrad.addColorStop(0, '#e2e8f0');
      knobGrad.addColorStop(1, '#475569');
      ctx.fillStyle = knobGrad;
      drawRoundedRect(ctx, 33, -44, 11, 14, 3);
      ctx.fill();
    }

    ctx.restore();
  };

  drawEarcup(-1);
  drawEarcup(1);

  ctx.restore();
}

export function getStudioHeadphonesAssets(): StudioHeadphonesAssets {
  if (cachedAssets) return cachedAssets;

  // 1. Before Canvas: Studio Bokeh Backdrop + Headphones + Floor Reflection Shadow
  const beforeCanvas = document.createElement('canvas');
  beforeCanvas.width = CANVAS_W;
  beforeCanvas.height = CANVAS_H;
  const bCtx = beforeCanvas.getContext('2d');
  if (bCtx) {
    drawStudioBokehBackdrop(bCtx, CANVAS_W, CANVAS_H);
    drawHeadphonesProduct(bCtx, CANVAS_W * 0.5, CANVAS_H * 0.45, 1.06, true);
  }

  // 2. After Canvas: Pure Transparent Cutout (same exact geometry for razor-sharp split wipe)
  const afterCanvas = document.createElement('canvas');
  afterCanvas.width = CANVAS_W;
  afterCanvas.height = CANVAS_H;
  const aCtx = afterCanvas.getContext('2d');
  if (aCtx) {
    drawHeadphonesProduct(aCtx, CANVAS_W * 0.5, CANVAS_H * 0.45, 1.06, false);
  }

  cachedAssets = {
    beforeUrl: beforeCanvas.toDataURL('image/png'),
    afterUrl: afterCanvas.toDataURL('image/png'),
    width: CANVAS_W,
    height: CANVAS_H,
  };
  return cachedAssets;
}
