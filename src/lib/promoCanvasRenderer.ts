import {
  ERROR_SHARDS,
  ORBIT_RING_VERTICES,
  PRISM_EDGES,
  PRISM_FACES,
  PRISM_VERTICES,
  PROMO_HEIGHT,
  PROMO_SCENES,
  PROMO_WIDTH,
  STAR_PARTICLES,
  clamp01,
  computeCameraShake,
  computeVideoShrinkState,
  easeInCubic,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  easeOutExpo,
  projectPrismVertex,
  resolvePromoScene,
  segmentProgress,
} from './promoTimeline';
import { resolveActiveCue, splitCaptionLines } from './promoVoiceover';

const DISPLAY_FONT = '"Plus Jakarta Sans", "DM Sans", system-ui, -apple-system, sans-serif';
const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawVolumetricBackdrop(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  energy = 0.3,
  tintHex: 'cyan' | 'red' | 'emerald' | 'indigo' = 'cyan'
) {
  ctx.fillStyle = '#050811';
  ctx.fillRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT);

  const primaryRgb =
    tintHex === 'red'
      ? '239, 68, 68'
      : tintHex === 'emerald'
        ? '16, 185, 129'
        : tintHex === 'indigo'
          ? '99, 102, 241'
          : '6, 182, 212';

  const driftX = Math.sin(timeSec * 0.42) * 120;
  const driftY = Math.cos(timeSec * 0.34) * 95;

  // Dual volumetric nebula clouds
  const g1 = ctx.createRadialGradient(
    280 + driftX,
    460 + driftY,
    40,
    280 + driftX,
    460 + driftY,
    820
  );
  g1.addColorStop(0, `rgba(${primaryRgb}, ${0.2 + energy * 0.14})`);
  g1.addColorStop(0.55, `rgba(${primaryRgb}, 0.05)`);
  g1.addColorStop(1, 'rgba(5, 8, 17, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT);

  const g2 = ctx.createRadialGradient(
    810 - driftX * 0.85,
    1420 - driftY * 0.85,
    60,
    810 - driftX * 0.85,
    1420 - driftY * 0.85,
    880
  );
  g2.addColorStop(0, `rgba(99, 102, 241, ${0.22 + energy * 0.12})`);
  g2.addColorStop(0.55, 'rgba(37, 99, 235, 0.05)');
  g2.addColorStop(1, 'rgba(5, 8, 17, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT);

  // Subtle rotating volumetric god-rays from top-center
  ctx.save();
  ctx.translate(PROMO_WIDTH / 2, -140);
  ctx.rotate(Math.sin(timeSec * 0.22) * 0.14);
  for (let i = -2; i <= 2; i++) {
    const rayAngle = i * 0.21;
    ctx.save();
    ctx.rotate(rayAngle);
    const rayGrad = ctx.createLinearGradient(0, 0, 0, 1700);
    rayGrad.addColorStop(0, `rgba(${primaryRgb}, ${0.08 + energy * 0.04})`);
    rayGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(-24, 0);
    ctx.lineTo(24, 0);
    ctx.lineTo(140, 1700);
    ctx.lineTo(-140, 1700);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Precision obsidian architectural grid
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
  ctx.lineWidth = 1;
  const step = 72;
  const scrollY = (timeSec * 18) % step;
  for (let x = 0; x <= PROMO_WIDTH; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, PROMO_HEIGHT);
    ctx.stroke();
  }
  for (let y = -step; y <= PROMO_HEIGHT + step; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y + scrollY);
    ctx.lineTo(PROMO_WIDTH, y + scrollY);
    ctx.stroke();
  }
  ctx.restore();

  // 3D parallax starfield & bokeh dust motes
  ctx.save();
  STAR_PARTICLES.forEach((p, idx) => {
    const pyNorm = ((p.y + timeSec * p.speed * 0.09) % 2 + 2) % 2 - 1;
    const px = PROMO_WIDTH / 2 + (p.x + Math.sin(timeSec * 0.4 + idx) * 0.03) * (PROMO_WIDTH * 0.56);
    const py = PROMO_HEIGHT / 2 + pyNorm * (PROMO_HEIGHT * 0.55);
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(timeSec * (1.2 + p.speed * 2) + idx));
    const alpha = twinkle * (0.2 + p.depth * 0.28);
    ctx.globalAlpha = clamp01(alpha);
    ctx.fillStyle =
      p.tint === 'emerald'
        ? '#6EE7B7'
        : p.tint === 'indigo'
          ? '#A5B4FC'
          : p.tint === 'cyan'
            ? '#67E8F9'
            : '#F1F5F9';
    ctx.beginPath();
    ctx.arc(px, py, p.size * (p.depth > 1.3 ? 1.45 : 0.85), 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Cinematic vignette
  const vig = ctx.createRadialGradient(
    PROMO_WIDTH / 2,
    PROMO_HEIGHT / 2,
    380,
    PROMO_WIDTH / 2,
    PROMO_HEIGHT / 2,
    1260
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2, 4, 10, 0.62)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT);
}

function drawAnamorphicFlare(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  intensity: number,
  color = '103, 232, 249'
) {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const hGrad = ctx.createLinearGradient(x - width / 2, y, x + width / 2, y);
  hGrad.addColorStop(0, `rgba(${color}, 0)`);
  hGrad.addColorStop(0.5, `rgba(${color}, ${intensity * 0.85})`);
  hGrad.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = hGrad;
  ctx.fillRect(x - width / 2, y - 5, width, 10);

  const core = ctx.createRadialGradient(x, y, 2, x, y, 160);
  core.addColorStop(0, `rgba(255, 255, 255, ${intensity * 0.9})`);
  core.addColorStop(0.35, `rgba(${color}, ${intensity * 0.5})`);
  core.addColorStop(1, `rgba(${color}, 0)`);
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, 160, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPrismLogo(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  pulse = 0,
  sheenPhase = -1
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 64;
  ctx.scale(s, s);

  const aura = ctx.createRadialGradient(0, 0, 8, 0, 0, 56 + pulse * 10);
  aura.addColorStop(0, `rgba(6, 182, 212, ${0.42 + pulse * 0.16})`);
  aura.addColorStop(0.5, 'rgba(99, 102, 241, 0.2)');
  aura.addColorStop(1, 'rgba(9, 13, 22, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 62 + pulse * 10, 0, Math.PI * 2);
  ctx.fill();

  roundRectPath(ctx, -30, -30, 60, 60, 16);
  ctx.fillStyle = '#090D16';
  ctx.fill();

  const tileGlow = ctx.createLinearGradient(-26, -26, 26, 26);
  tileGlow.addColorStop(0, 'rgba(6, 182, 212, 0.36)');
  tileGlow.addColorStop(0.5, 'rgba(9, 13, 22, 0)');
  tileGlow.addColorStop(1, 'rgba(99, 102, 241, 0.42)');
  ctx.fillStyle = tileGlow;
  ctx.fill();

  const borderGrad = ctx.createLinearGradient(-28, -28, 28, 28);
  borderGrad.addColorStop(0, 'rgba(103, 232, 249, 0.98)');
  borderGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.45)');
  borderGrad.addColorStop(1, 'rgba(129, 140, 248, 0.98)');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 1.9;
  ctx.stroke();

  // Glass drop glow
  ctx.shadowColor = 'rgba(56, 189, 248, 0.72)';
  ctx.shadowBlur = 16;

  // Left cyan facet
  ctx.beginPath();
  ctx.moveTo(0, -19.5);
  ctx.bezierCurveTo(0, -19.5, -14, -4, -14, 5.5);
  ctx.bezierCurveTo(-14, 13.23, -7.73, 19.5, 0, 19.5);
  ctx.closePath();
  const leftGrad = ctx.createLinearGradient(0, -20, -14, 16);
  leftGrad.addColorStop(0, '#A5F3FC');
  leftGrad.addColorStop(0.55, '#06B6D4');
  leftGrad.addColorStop(1, '#0E7490');
  ctx.fillStyle = leftGrad;
  ctx.fill();

  // Right indigo facet
  ctx.beginPath();
  ctx.moveTo(0, -19.5);
  ctx.bezierCurveTo(0, -19.5, 14, -4, 14, 5.5);
  ctx.bezierCurveTo(14, 13.23, 7.73, 19.5, 0, 19.5);
  ctx.closePath();
  const rightGrad = ctx.createLinearGradient(0, -20, 14, 16);
  rightGrad.addColorStop(0, '#C7D2FE');
  rightGrad.addColorStop(0.55, '#6366F1');
  rightGrad.addColorStop(1, '#312E81');
  ctx.fillStyle = rightGrad;
  ctx.fill();

  ctx.shadowBlur = 0;

  // Inner diamond highlight
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(9.5, 4.5);
  ctx.lineTo(0, 13);
  ctx.lineTo(-9.5, 4.5);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(-5.5, -0.5, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();

  // Optional diagonal specular glass sheen sweep
  if (sheenPhase >= 0 && sheenPhase <= 1) {
    ctx.save();
    roundRectPath(ctx, -30, -30, 60, 60, 16);
    ctx.clip();
    const sx = -75 + sheenPhase * 150;
    ctx.rotate(-0.45);
    const sheen = ctx.createLinearGradient(sx, 0, sx + 22, 0);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.52)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(sx, -60, 22, 120);
    ctx.restore();
  }

  ctx.restore();
}

function drawChapterHeader(
  ctx: CanvasRenderingContext2D,
  chapterNum: string,
  kicker: string,
  titleLines: string[],
  y: number,
  appear: number,
  accent = '#38BDF8'
) {
  ctx.save();
  ctx.globalAlpha = clamp01(appear);
  ctx.translate(0, (1 - easeOutCubic(appear)) * 38);

  // Subtle chapter pill
  ctx.font = `700 22px ${MONO_FONT}`;
  const label = `CH. ${chapterNum}  ·  ${kicker.toUpperCase()}`;
  const tw = ctx.measureText(label).width;
  const pillW = Math.min(920, tw + 56);
  roundRectPath(ctx, PROMO_WIDTH / 2 - pillW / 2, y - 34, pillW, 48, 24);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.fillText(label, PROMO_WIDTH / 2, y - 2);

  // Main kinetic title
  ctx.font = `900 66px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 18;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, PROMO_WIDTH / 2, y + 84 + idx * 78);
  });
  ctx.shadowBlur = 0;

  ctx.restore();
}

function drawHudScanlines(ctx: CanvasRenderingContext2D, globalSec: number) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.016)';
  for (let y = 0; y < PROMO_HEIGHT; y += 6) {
    ctx.fillRect(0, y, PROMO_WIDTH, 1.5);
  }
  // Subtle sweeping telemetry scan bar
  const scanY = (globalSec * 240) % (PROMO_HEIGHT + 220) - 110;
  const sg = ctx.createLinearGradient(0, scanY - 70, 0, scanY + 70);
  sg.addColorStop(0, 'rgba(56, 189, 248, 0)');
  sg.addColorStop(0.5, 'rgba(56, 189, 248, 0.045)');
  sg.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, scanY - 70, PROMO_WIDTH, 140);
  ctx.restore();
}

function drawChromaticFlash(ctx: CanvasRenderingContext2D, intensity: number) {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = `rgba(6, 182, 212, ${intensity * 0.35})`;
  ctx.fillRect(-14 * intensity, 0, PROMO_WIDTH, PROMO_HEIGHT);
  ctx.fillStyle = `rgba(244, 63, 94, ${intensity * 0.25})`;
  ctx.fillRect(14 * intensity, 0, PROMO_WIDTH, PROMO_HEIGHT);
  ctx.restore();
}

// ============================================================================
// CHAPTER I (0-15s): OVERTURE — THE CLOUD PROBLEM
// ============================================================================
function drawOvertureScene(ctx: CanvasRenderingContext2D, localSec: number, globalSec: number) {
  drawVolumetricBackdrop(ctx, globalSec, 0.35, 'cyan');

  const logoIn = easeOutBack(segmentProgress(localSec, 0.3, 2.2));
  const ringExpand = easeOutExpo(segmentProgress(localSec, 0.2, 3.8));
  const textIn = easeOutCubic(segmentProgress(localSec, 1.8, 3.6));
  const popupsIn = easeOutCubic(segmentProgress(localSec, 5.2, 13.8));
  const pulse = (Math.sin(globalSec * 3.8) + 1) * 0.5;

  // Pulsing energy rings around prism birth
  ctx.save();
  ctx.translate(PROMO_WIDTH / 2, 540);
  for (let i = 0; i < 3; i++) {
    const r = (145 + i * 74) * (0.4 + 0.6 * ringExpand) + Math.sin(globalSec * 2 + i) * 8;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(6, 182, 212, 0.28)' : 'rgba(99, 102, 241, 0.24)';
    ctx.lineWidth = i === 0 ? 4 : 2;
    ctx.setLineDash(i === 1 ? [18, 14] : []);
    ctx.stroke();
  }
  ctx.restore();

  drawAnamorphicFlare(
    ctx,
    PROMO_WIDTH / 2 + Math.sin(localSec * 0.7) * 140,
    540,
    980,
    clamp01(Math.sin(clamp01(localSec / 4.5) * Math.PI)) * 0.9
  );

  // Hero Prism Logo
  ctx.save();
  ctx.translate(PROMO_WIDTH / 2, 540 + Math.sin(globalSec * 1.9) * 12);
  ctx.scale(logoIn, logoIn);
  drawPrismLogo(ctx, 0, 0, 260, pulse, ((localSec * 0.45) % 1.4));
  ctx.restore();

  // Brand lockup
  ctx.save();
  ctx.globalAlpha = clamp01(textIn);
  ctx.textAlign = 'center';
  ctx.font = `900 72px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('DropPress', PROMO_WIDTH / 2, 765);
  ctx.font = `700 26px ${MONO_FONT}`;
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('DIRECTOR\'S CUT  ·  LOCAL STUDIO ENGINE', PROMO_WIDTH / 2, 818);
  ctx.restore();

  // Story line
  const copy1 = easeOutCubic(segmentProgress(localSec, 3.0, 4.4));
  ctx.save();
  ctx.globalAlpha = clamp01(copy1);
  ctx.translate(0, (1 - copy1) * 32);
  ctx.textAlign = 'center';
  ctx.font = `800 54px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText('Every day, millions upload', PROMO_WIDTH / 2, 960);
  ctx.fillStyle = '#67E8F9';
  ctx.fillText('private files to strangers.', PROMO_WIDTH / 2, 1032);
  ctx.restore();

  // Orbiting fake cloud-upload annoyance cards
  const popups = [
    { label: 'WAIT 45 SECONDS...', sub: 'Queue #842', color: '#F59E0B', x: -240, y: 1210, delay: 0.0 },
    { label: 'UPGRADE · $12 / MO', sub: 'Locked HD Export', color: '#EF4444', x: 230, y: 1300, delay: 0.16 },
    { label: 'WATERMARK ADDED', sub: 'Free Tier Limit', color: '#EC4899', x: -165, y: 1410, delay: 0.32 },
    { label: 'CLOUD UPLOAD 100%', sub: 'Where did it go?', color: '#A855F7', x: 185, y: 1515, delay: 0.48 },
  ];
  popups.forEach((p, i) => {
    const a = easeOutBack(clamp01((popupsIn - p.delay) / 0.35));
    if (a <= 0.01) return;
    ctx.save();
    ctx.translate(
      PROMO_WIDTH / 2 + p.x + Math.sin(globalSec * 1.6 + i) * 14,
      p.y + Math.cos(globalSec * 1.3 + i) * 10
    );
    ctx.rotate((i % 2 === 0 ? -1 : 1) * 0.055);
    ctx.scale(a, a);
    ctx.globalAlpha = clamp01(a);
    roundRectPath(ctx, -220, -48, 440, 96, 22);
    ctx.fillStyle = 'rgba(15, 20, 34, 0.94)';
    ctx.fill();
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 3;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = 'center';
    ctx.font = `800 28px ${MONO_FONT}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(p.label, 0, -4);
    ctx.font = `600 21px ${DISPLAY_FONT}`;
    ctx.fillStyle = p.color;
    ctx.fillText(p.sub, 0, 30);
    ctx.restore();
  });

  // Dramatic glitch crescendo right before Chapter II
  if (localSec > 13.6) {
    drawChromaticFlash(ctx, segmentProgress(localSec, 13.6, 15.0));
  }
}

// ============================================================================
// CHAPTER II (15-30s): THE 10MB WALL SHATTERS
// ============================================================================
function drawShatterScene(ctx: CanvasRenderingContext2D, localSec: number, globalSec: number) {
  const bladeT = segmentProgress(localSec, 6.2, 6.85);
  const shatterT = segmentProgress(localSec, 6.65, 11.4);
  const slamShake = computeCameraShake(localSec, 1.35, 0.9, 24);
  const blastShake = computeCameraShake(localSec, 6.65, 1.3, 36);

  ctx.save();
  ctx.translate(slamShake.dx + blastShake.dx, slamShake.dy + blastShake.dy);
  ctx.rotate(slamShake.rot + blastShake.rot);

  drawVolumetricBackdrop(ctx, globalSec, shatterT > 0 ? 0.55 : 0.35, shatterT > 0.15 ? 'cyan' : 'red');

  drawChapterHeader(
    ctx,
    'II',
    'The Breaking Point',
    ['No more 10MB', 'upload errors'],
    280,
    easeOutCubic(segmentProgress(localSec, 0, 1.1)),
    shatterT > 0.15 ? '#38BDF8' : '#F87171'
  );

  const badgeX = PROMO_WIDTH / 2;
  const badgeY = 930;
  const slamIn = easeOutExpo(segmentProgress(localSec, 0.6, 1.45));
  const shakeX =
    localSec > 3.2 && localSec < 6.65 ? Math.sin((localSec - 3.2) * 58) * (6 + (localSec - 3.2) * 4) : 0;

  if (shatterT <= 0.01) {
    ctx.save();
    ctx.translate(badgeX + shakeX, badgeY - (1 - slamIn) * 420);
    ctx.scale(0.85 + 0.15 * slamIn, 0.85 + 0.15 * slamIn);

    roundRectPath(ctx, -430, -135, 860, 270, 36);
    ctx.fillStyle = 'rgba(38, 12, 18, 0.95)';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.95)';
    ctx.shadowColor = 'rgba(239, 68, 68, 0.65)';
    ctx.shadowBlur = 46;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.arc(-325, 0, 56, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
    ctx.fill();
    ctx.font = `900 72px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#F87171';
    ctx.textAlign = 'center';
    ctx.fillText('!', -325, 24);

    ctx.textAlign = 'left';
    ctx.font = `900 46px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#FECACA';
    ctx.fillText('Your files are too powerful', -240, -18);
    ctx.font = `700 34px ${MONO_FONT}`;
    ctx.fillStyle = '#F87171';
    ctx.fillText('Max file size is 10.00 MB', -240, 44);
    ctx.font = `600 24px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#FCA5A5';
    ctx.fillText('Please buy Nitro to upload your clip.', -240, 88);
    ctx.restore();
  }

  // Cyan energy blade slicing diagonally right before shatter
  if (bladeT > 0 && bladeT < 1) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const x1 = -120 + bladeT * 1380;
    const y1 = 1280 - bladeT * 720;
    const x2 = x1 - 480;
    const y2 = y1 + 250;
    const bladeGrad = ctx.createLinearGradient(x2, y2, x1, y1);
    bladeGrad.addColorStop(0, 'rgba(6, 182, 212, 0)');
    bladeGrad.addColorStop(0.7, 'rgba(103, 232, 249, 0.9)');
    bladeGrad.addColorStop(1, 'rgba(255, 255, 255, 1)');
    ctx.strokeStyle = bladeGrad;
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.restore();
  }

  // Shockwave rings + 64 exploding glass shards
  if (shatterT > 0.01) {
    const wave = clamp01(shatterT * 2.2);
    ctx.save();
    ctx.globalAlpha = clamp01(1 - wave);
    ctx.strokeStyle = '#67E8F9';
    ctx.lineWidth = 18 * (1 - wave);
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, 90 + wave * 680, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#A5B4FC';
    ctx.lineWidth = 9 * (1 - wave);
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, 60 + wave * 480, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    drawAnamorphicFlare(ctx, badgeX, badgeY, 1080, clamp01(1 - shatterT * 2.5));

    ERROR_SHARDS.forEach((shard) => {
      const t = easeOutCubic(shatterT);
      const px = badgeX + shard.ox + shard.vx * t * 1.1;
      const py = badgeY + shard.oy + shard.vy * t + 920 * t * t;
      const rot = shard.rotation + shard.vRot * t;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.globalAlpha = clamp01(1 - shatterT * 0.85);
      ctx.beginPath();
      shard.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.fillStyle =
        shard.hue === 'cyan'
          ? '#38BDF8'
          : shard.hue === 'amber'
            ? '#FBBF24'
            : shard.hue === 'slate'
              ? '#334155'
              : '#EF4444';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    });

    // Dramatic mantra reveal
    const lines = [
      { text: 'STOP PAYING.', y: 920, start: 7.4, color: '#F8FAFC' },
      { text: 'STOP WAITING.', y: 1030, start: 8.5, color: '#67E8F9' },
      { text: 'STOP UPLOADING.', y: 1140, start: 9.6, color: '#A5B4FC' },
    ];
    lines.forEach((line) => {
      const a = easeOutBack(segmentProgress(localSec, line.start, line.start + 1.0));
      if (a <= 0.01) return;
      ctx.save();
      ctx.translate(PROMO_WIDTH / 2, line.y);
      ctx.scale(a, a);
      ctx.globalAlpha = clamp01(a);
      ctx.textAlign = 'center';
      ctx.font = `900 78px ${DISPLAY_FONT}`;
      ctx.fillStyle = line.color;
      ctx.shadowColor = 'rgba(6, 182, 212, 0.35)';
      ctx.shadowBlur = 24;
      ctx.fillText(line.text, 0, 0);
      ctx.restore();
    });

    const footerIn = easeOutCubic(segmentProgress(localSec, 11.2, 12.6));
    ctx.save();
    ctx.globalAlpha = footerIn;
    roundRectPath(ctx, PROMO_WIDTH / 2 - 310, 1340, 620, 86, 43);
    ctx.fillStyle = 'rgba(6, 182, 212, 0.16)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `800 32px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#E0F2FE';
    ctx.fillText('Run everything locally in Chrome.', PROMO_WIDTH / 2, 1394);
    ctx.restore();
  }

  ctx.restore();
}

// ============================================================================
// CHAPTER III (30-46s): DISCORD 10MB VIDEO ENGINE
// ============================================================================
function drawVideoEngineScene(ctx: CanvasRenderingContext2D, localSec: number, globalSec: number) {
  const shrink = computeVideoShrinkState(localSec);
  drawVolumetricBackdrop(ctx, globalSec, 0.4, shrink.isComplete ? 'emerald' : 'cyan');

  drawChapterHeader(
    ctx,
    'III',
    'Discord 10MB Engine',
    ['4K clips shrunk', 'in 0.3 seconds'],
    255,
    easeOutCubic(segmentProgress(localSec, 0, 1.0)),
    shrink.isComplete ? '#4ADE80' : '#38BDF8'
  );

  // Holographic Studio Console
  const boxX = 86;
  const boxY = 560;
  const boxW = 908;
  const boxH = 1040;

  ctx.save();
  roundRectPath(ctx, boxX, boxY, boxW, boxH, 44);
  ctx.fillStyle = 'rgba(10, 16, 30, 0.94)';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = shrink.isComplete
    ? 'rgba(74, 222, 128, 0.8)'
    : 'rgba(56, 189, 248, 0.55)';
  ctx.shadowColor = shrink.isComplete
    ? 'rgba(34, 197, 94, 0.32)'
    : 'rgba(6, 182, 212, 0.25)';
  ctx.shadowBlur = 46;
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Console Header
  drawPrismLogo(ctx, boxX + 66, boxY + 66, 58, 0.2);
  ctx.textAlign = 'left';
  ctx.font = `800 32px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('Video Shrinker Engine', boxX + 116, boxY + 77);
  ctx.textAlign = 'right';
  ctx.font = `700 24px ${MONO_FONT}`;
  ctx.fillStyle = '#4ADE80';
  ctx.fillText('0 BYTES UPLOADED', boxX + boxW - 44, boxY + 75);

  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(boxX + 38, boxY + 124);
  ctx.lineTo(boxX + boxW - 38, boxY + 124);
  ctx.stroke();

  // Animated dropping file card
  const cardStartY = 470;
  const cardEndY = 745;
  const cardY = cardStartY + (cardEndY - cardStartY) * shrink.dropProgress;

  ctx.save();
  ctx.translate(PROMO_WIDTH / 2, cardY + 100);
  roundRectPath(ctx, -395, -108, 790, 216, 28);
  ctx.fillStyle = shrink.isComplete
    ? 'rgba(10, 38, 28, 0.96)'
    : 'rgba(20, 30, 52, 0.96)';
  ctx.fill();
  ctx.strokeStyle = shrink.isComplete ? '#4ADE80' : '#6366F1';
  ctx.lineWidth = 3;
  ctx.stroke();

  roundRectPath(ctx, -358, -66, 132, 132, 22);
  const ig = ctx.createLinearGradient(-358, -66, -226, 66);
  ig.addColorStop(0, shrink.isComplete ? '#16A34A' : '#06B6D4');
  ig.addColorStop(1, shrink.isComplete ? '#06B6D4' : '#6366F1');
  ctx.fillStyle = ig;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = `900 34px ${MONO_FONT}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('4K', -292, 12);

  ctx.textAlign = 'left';
  ctx.font = `800 38px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('clip_4k_hdr_60fps.mp4', -196, -22);
  ctx.font = `800 44px ${MONO_FONT}`;
  ctx.fillStyle = shrink.isComplete ? '#4ADE80' : '#F87171';
  ctx.fillText(`${shrink.sizeMb.toFixed(1)} MB`, -196, 44);

  if (shrink.isComplete) {
    roundRectPath(ctx, 50, 8, 305, 52, 26);
    ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(74, 222, 128, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `800 24px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#86EFAC';
    ctx.fillText('DISCORD READY ✓', 202, 43);
  }
  ctx.restore();

  // Live animated bitrate waveform oscilloscope
  const waveX = boxX + 52;
  const waveY = boxY + 465;
  const waveW = boxW - 104;
  const waveH = 190;
  roundRectPath(ctx, waveX, waveY, waveW, waveH, 24);
  ctx.fillStyle = 'rgba(5, 10, 22, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const bars = 44;
  const bw = (waveW - 64) / bars;
  for (let i = 0; i < bars; i++) {
    const freq = Math.sin(globalSec * 7 + i * 0.48) * 0.5 + 0.5;
    const activeAmp = shrink.isComplete ? 0.28 + freq * 0.35 : 0.22 + freq * 0.72;
    const h = Math.max(12, activeAmp * (waveH - 64));
    const bx = waveX + 32 + i * bw;
    const by = waveY + waveH / 2 - h / 2;
    ctx.fillStyle = shrink.isComplete
      ? `rgba(74, 222, 128, ${0.45 + freq * 0.45})`
      : i / bars < shrink.compressProgress
        ? '#38BDF8'
        : 'rgba(148, 163, 184, 0.24)';
    roundRectPath(ctx, bx + 2, by, Math.max(4, bw - 5), h, 4);
    ctx.fill();
  }

  ctx.textAlign = 'left';
  ctx.font = `600 20px ${MONO_FONT}`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('TARGET BITRATE SOLVER  ·  2-PASS ADAPTIVE', waveX + 26, waveY + 32);

  // Progress bar
  const barX = boxX + 52;
  const barY = boxY + 725;
  const barW = boxW - 104;
  ctx.textAlign = 'left';
  ctx.font = `700 28px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(
    shrink.isComplete ? 'Compression Complete — Ready to Post' : 'Shrinking locally with Web Worker...',
    barX,
    barY - 26
  );
  ctx.textAlign = 'right';
  ctx.font = `800 32px ${MONO_FONT}`;
  ctx.fillStyle = shrink.isComplete ? '#4ADE80' : '#38BDF8';
  ctx.fillText(`${Math.round(shrink.compressProgress * 100)}%`, barX + barW, barY - 26);

  roundRectPath(ctx, barX, barY, barW, 42, 21);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();

  if (shrink.compressProgress > 0.01) {
    roundRectPath(ctx, barX, barY, Math.max(42, barW * shrink.compressProgress), 42, 21);
    const pg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    pg.addColorStop(0, '#06B6D4');
    pg.addColorStop(0.55, '#6366F1');
    pg.addColorStop(1, '#22C55E');
    ctx.fillStyle = pg;
    ctx.shadowColor = shrink.isComplete ? 'rgba(34, 197, 94, 0.7)' : 'rgba(6, 182, 212, 0.65)';
    ctx.shadowBlur = 24;
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  // Stats strip
  const sy = boxY + 865;
  const stats = [
    { label: 'BEFORE', value: '48.2 MB', color: '#F87171' },
    { label: 'AFTER', value: `${shrink.sizeMb.toFixed(1)} MB`, color: shrink.isComplete ? '#4ADE80' : '#38BDF8' },
    { label: 'SAVED', value: `-${Math.round((1 - shrink.sizeMb / 48.2) * 100)}%`, color: '#A5B4FC' },
  ];
  const cw = (boxW - 88) / 3;
  stats.forEach((st, i) => {
    const cx = boxX + 44 + cw * i + cw / 2;
    ctx.textAlign = 'center';
    ctx.font = `700 22px ${MONO_FONT}`;
    ctx.fillStyle = '#64748B';
    ctx.fillText(st.label, cx, sy);
    ctx.font = `900 48px ${MONO_FONT}`;
    ctx.fillStyle = st.color;
    ctx.fillText(st.value, cx, sy + 62);
  });

  // Emerald celebration particle burst when complete
  if (shrink.isComplete) {
    const burst = easeOutCubic(segmentProgress(localSec, 10.6, 13.5));
    if (burst < 1) {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const dist = 80 + burst * 420;
        const px = PROMO_WIDTH / 2 + Math.cos(a) * dist;
        const py = cardEndY + 100 + Math.sin(a) * dist * 0.65;
        ctx.save();
        ctx.globalAlpha = 1 - burst;
        ctx.fillStyle = i % 2 === 0 ? '#4ADE80' : '#67E8F9';
        ctx.beginPath();
        ctx.arc(px, py, 8 * (1 - burst * 0.5), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

// ============================================================================
// CHAPTER IV (46-62s): NEURAL AI BACKGROUND CUTOUT
// ============================================================================
function drawCheckerboard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cell = 32
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let row = 0; row * cell < h; row++) {
    for (let col = 0; col * cell < w; col++) {
      ctx.fillStyle = (row + col) % 2 === 0 ? '#1E293B' : '#0F172A';
      ctx.fillRect(x + col * cell, y + row * cell, cell, cell);
    }
  }
  ctx.restore();
}

function drawDetailedHeadphones(ctx: CanvasRenderingContext2D, cx: number, cy: number, glowing: boolean) {
  ctx.save();
  ctx.translate(cx, cy);
  if (glowing) {
    ctx.shadowColor = 'rgba(34, 211, 238, 0.62)';
    ctx.shadowBlur = 32;
  }

  // Headband outer arch
  ctx.beginPath();
  ctx.arc(0, -18, 175, Math.PI, 0, false);
  ctx.lineWidth = 42;
  ctx.strokeStyle = glowing ? '#38BDF8' : '#E2E8F0';
  ctx.lineCap = 'round';
  ctx.stroke();

  // Headband inner padding
  ctx.beginPath();
  ctx.arc(0, -18, 150, Math.PI * 1.07, -Math.PI * 0.07, false);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#4F46E5';
  ctx.stroke();

  // Metallic stems
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 12;
  ctx.beginPath();
  ctx.moveTo(-175, -18);
  ctx.lineTo(-175, 42);
  ctx.moveTo(175, -18);
  ctx.lineTo(175, 42);
  ctx.stroke();

  // Left & Right Ear Cups
  [-222, 132].forEach((ex, side) => {
    roundRectPath(ctx, ex, -28, 92, 200, 42);
    const cup = ctx.createLinearGradient(ex, -28, ex + 92, 172);
    cup.addColorStop(0, '#0F172A');
    cup.addColorStop(0.5, '#1E293B');
    cup.addColorStop(1, '#334155');
    ctx.fillStyle = cup;
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = side === 0 ? '#67E8F9' : '#A5B4FC';
    ctx.stroke();

    // Inner specular highlight strip
    roundRectPath(ctx, ex + 20, 6, 16, 132, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fill();
  });

  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawBgRemoveScene(ctx: CanvasRenderingContext2D, localSec: number, globalSec: number) {
  drawVolumetricBackdrop(ctx, globalSec, 0.35, 'cyan');

  drawChapterHeader(
    ctx,
    'IV',
    'Neural AI Cutout',
    ['Studio cutouts', 'on your own GPU'],
    255,
    easeOutCubic(segmentProgress(localSec, 0, 1.0)),
    '#22D3EE'
  );

  const cardX = 86;
  const cardY = 560;
  const cardW = 908;
  const cardH = 770;

  // Cycle backdrop presets on the cutout side
  const backdropIdx = localSec < 7.5 ? 0 : localSec < 10.2 ? 1 : localSec < 12.8 ? 2 : 3;
  const backdropLabels = ['TRANSPARENT PNG', 'CYBER GRADIENT', 'OBSIDIAN STUDIO', 'PURE E-COMMERCE'];

  const laserT = segmentProgress(localSec, 1.0, 4.2);
  const wipe = 0.08 + 0.84 * easeInOutCubic(segmentProgress(localSec, 3.8, 11.4));
  const wipeX = cardX + cardW * wipe;

  ctx.save();
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.clip();

  // Original noisy room background
  const orig = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  orig.addColorStop(0, '#4A2C40');
  orig.addColorStop(0.5, '#7C4D59');
  orig.addColorStop(1, '#2D3A4F');
  ctx.fillStyle = orig;
  ctx.fillRect(cardX, cardY, cardW, cardH);

  // Bokeh clutter circles
  const clutter = [
    { x: 180, y: 170, r: 110, c: 'rgba(251, 191, 36, 0.28)' },
    { x: 740, y: 260, r: 140, c: 'rgba(244, 114, 182, 0.26)' },
    { x: 260, y: 590, r: 130, c: 'rgba(96, 165, 250, 0.22)' },
    { x: 680, y: 610, r: 95, c: 'rgba(251, 146, 60, 0.22)' },
  ];
  clutter.forEach((c) => {
    ctx.fillStyle = c.c;
    ctx.beginPath();
    ctx.arc(cardX + c.x, cardY + c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
  });

  drawDetailedHeadphones(ctx, PROMO_WIDTH / 2, cardY + 395, false);

  // Right side cutout backdrop
  ctx.save();
  ctx.beginPath();
  ctx.rect(wipeX, cardY, cardX + cardW - wipeX, cardH);
  ctx.clip();

  if (backdropIdx === 0) {
    drawCheckerboard(ctx, cardX, cardY, cardW, cardH, 34);
  } else if (backdropIdx === 1) {
    const cg = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
    cg.addColorStop(0, '#0891B2');
    cg.addColorStop(1, '#4F46E5');
    ctx.fillStyle = cg;
    ctx.fillRect(cardX, cardY, cardW, cardH);
  } else if (backdropIdx === 2) {
    const ob = ctx.createRadialGradient(PROMO_WIDTH / 2, cardY + 380, 60, PROMO_WIDTH / 2, cardY + 380, 560);
    ob.addColorStop(0, '#1E293B');
    ob.addColorStop(1, '#020617');
    ctx.fillStyle = ob;
    ctx.fillRect(cardX, cardY, cardW, cardH);
  } else {
    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(cardX, cardY, cardW, cardH);
  }

  drawDetailedHeadphones(ctx, PROMO_WIDTH / 2, cardY + 395, backdropIdx !== 3);
  ctx.restore();

  // Vertical neural segmentation laser pass
  if (laserT > 0 && laserT < 1) {
    const ly = cardY + laserT * cardH;
    const lg = ctx.createLinearGradient(0, ly - 90, 0, ly + 16);
    lg.addColorStop(0, 'rgba(34, 211, 238, 0)');
    lg.addColorStop(1, 'rgba(34, 211, 238, 0.45)');
    ctx.fillStyle = lg;
    ctx.fillRect(cardX, ly - 90, cardW, 106);

    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cardX, ly);
    ctx.lineTo(cardX + cardW, ly);
    ctx.stroke();
  }

  // Glowing split wipe handle
  if (localSec > 3.6) {
    ctx.strokeStyle = '#67E8F9';
    ctx.lineWidth = 6;
    ctx.shadowColor = 'rgba(103, 232, 249, 0.9)';
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.moveTo(wipeX, cardY);
    ctx.lineTo(wipeX, cardY + cardH);
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.arc(wipeX, cardY + cardH / 2, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#090D16';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#67E8F9';
    ctx.stroke();
  }

  // Labels
  roundRectPath(ctx, cardX + 26, cardY + 26, 174, 50, 25);
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.fill();
  ctx.font = `700 22px ${MONO_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.fillText('ORIGINAL', cardX + 113, cardY + 59);

  roundRectPath(ctx, cardX + cardW - 294, cardY + 26, 268, 50, 25);
  ctx.fillStyle = 'rgba(6, 182, 212, 0.85)';
  ctx.fill();
  ctx.fillStyle = '#050811';
  ctx.fillText(backdropLabels[backdropIdx], cardX + cardW - 160, cardY + 59);
  ctx.restore();

  roundRectPath(ctx, cardX, cardY, cardW, cardH, 40);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Telemetry strip below
  const tags = ['RMBG-1.4 ONNX', 'WebGPU ACCEL', 'HAIR-EDGE ALPHA'];
  tags.forEach((tag, i) => {
    const tx = 135 + i * 282;
    roundRectPath(ctx, tx, 1410, 246, 68, 34);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `700 21px ${MONO_FONT}`;
    ctx.fillStyle = '#67E8F9';
    ctx.fillText(tag, tx + 123, 1452);
  });
}

// ============================================================================
// CHAPTER V (62-78s): 3D STUDIO & VOLUMETRIC MESH
// ============================================================================
function drawStudio3dScene(ctx: CanvasRenderingContext2D, localSec: number, globalSec: number) {
  drawVolumetricBackdrop(ctx, globalSec, 0.45, 'indigo');

  drawChapterHeader(
    ctx,
    'V',
    '3D Studio Engine',
    ['True 360° meshes', 'ready for Blender'],
    255,
    easeOutCubic(segmentProgress(localSec, 0, 1.0)),
    '#A5B4FC'
  );

  // Determine active render pass (0=Point Cloud, 1=Wireframe, 2=Normal, 3=PBR Studio)
  const passIdx = localSec < 3.6 ? 0 : localSec < 7.2 ? 1 : localSec < 11.2 ? 2 : 3;
  const passLabels = ['PASS 01 · POINT CLOUD', 'PASS 02 · WIREFRAME TOPOLOGY', 'PASS 03 · NORMAL SHADING', 'PASS 04 · PBR STUDIO'];

  const vpX = 76;
  const vpY = 560;
  const vpW = 928;
  const vpH = 920;

  ctx.save();
  roundRectPath(ctx, vpX, vpY, vpW, vpH, 42);
  ctx.fillStyle = 'rgba(8, 12, 24, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.55)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Perspective turntable floor grid
  ctx.save();
  roundRectPath(ctx, vpX, vpY, vpW, vpH, 42);
  ctx.clip();
  const floorY = vpY + 710;
  ctx.strokeStyle = 'rgba(99, 102, 241, 0.18)';
  ctx.lineWidth = 2;
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.moveTo(PROMO_WIDTH / 2 + i * 75, floorY - 120);
    ctx.lineTo(PROMO_WIDTH / 2 + i * 190, floorY + 230);
    ctx.stroke();
  }
  for (let j = 0; j < 6; j++) {
    const yy = floorY - 90 + j * j * 14;
    ctx.beginPath();
    ctx.moveTo(vpX, yy);
    ctx.lineTo(vpX + vpW, yy);
    ctx.stroke();
  }
  ctx.restore();

  // Render pass badge
  roundRectPath(ctx, vpX + 34, vpY + 34, 430, 54, 27);
  ctx.fillStyle = 'rgba(99, 102, 241, 0.22)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(165, 180, 252, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `700 22px ${MONO_FONT}`;
  ctx.fillStyle = '#C7D2FE';
  ctx.fillText(passLabels[passIdx], vpX + 249, vpY + 69);

  // Rotate multi-tier crystalline prism
  const cx = PROMO_WIDTH / 2;
  const cy = vpY + 465;
  const scale = 200;
  const rotY = localSec * 0.92;
  const rotX = 0.24 + Math.sin(localSec * 0.65) * 0.16;

  // Orbit satellite ring
  const ringProj = ORBIT_RING_VERTICES.map((v) =>
    projectPrismVertex(v, -rotY * 0.7, rotX + 0.35, cx, cy, scale)
  );
  ctx.save();
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.52)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ringProj.forEach((p, idx) => {
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  const projected = PRISM_VERTICES.map((v) => projectPrismVertex(v, rotY, rotX, cx, cy, scale));

  // Faces (Normal Shading & PBR passes)
  if (passIdx >= 2) {
    const ordered = PRISM_FACES.map((face, idx) => ({
      face,
      idx,
      avgZ: (projected[face[0]].z + projected[face[1]].z + projected[face[2]].z) / 3,
    })).sort((a, b) => a.avgZ - b.avgZ);

    ordered.forEach(({ face, idx, avgZ }) => {
      const [a, b, c] = face;
      ctx.beginPath();
      ctx.moveTo(projected[a].x, projected[a].y);
      ctx.lineTo(projected[b].x, projected[b].y);
      ctx.lineTo(projected[c].x, projected[c].y);
      ctx.closePath();
      const l = clamp01((avgZ + 1.4) / 2.6);
      if (passIdx === 2) {
        const hue = (idx * 17 + 185) % 360;
        ctx.fillStyle = `hsla(${hue}, 82%, ${38 + l * 32}%, 0.82)`;
      } else {
        const isCyan = idx % 2 === 0;
        ctx.fillStyle = isCyan
          ? `rgba(6, 182, 212, ${0.42 + l * 0.52})`
          : `rgba(99, 102, 241, ${0.42 + l * 0.52})`;
      }
      ctx.fill();
    });
  }

  // Edges (Wireframe + PBR rim edges)
  if (passIdx >= 1) {
    ctx.strokeStyle =
      passIdx === 1
        ? 'rgba(103, 232, 249, 0.92)'
        : passIdx === 2
          ? 'rgba(255, 255, 255, 0.25)'
          : 'rgba(224, 242, 254, 0.65)';
    ctx.lineWidth = passIdx === 1 ? 3 : 2;
    PRISM_EDGES.forEach(([a, b]) => {
      ctx.beginPath();
      ctx.moveTo(projected[a].x, projected[a].y);
      ctx.lineTo(projected[b].x, projected[b].y);
      ctx.stroke();
    });
  }

  // Vertices (strong glow in Point Cloud pass)
  projected.forEach((p) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, passIdx === 0 ? 10 : 5, 0, Math.PI * 2);
    ctx.fillStyle = passIdx === 0 ? '#67E8F9' : '#FFFFFF';
    if (passIdx === 0) {
      ctx.shadowColor = '#22D3EE';
      ctx.shadowBlur = 16;
    }
    ctx.fill();
    ctx.shadowBlur = 0;
  });

  // Export pills at bottom of viewport
  ctx.textAlign = 'center';
  ctx.font = `800 32px ${MONO_FONT}`;
  ctx.fillStyle = '#E0F2FE';
  ctx.fillText('.GLB   ·   .OBJ   ·   .STL   EXPORT', PROMO_WIDTH / 2, vpY + vpH - 48);
  ctx.restore();
}

// ============================================================================
// CHAPTER VI (78-94s): PDF TOOLKIT & DOCUMENT VAULT
// ============================================================================
function drawPdfScene(ctx: CanvasRenderingContext2D, localSec: number, globalSec: number) {
  drawVolumetricBackdrop(ctx, globalSec, 0.35, 'cyan');

  drawChapterHeader(
    ctx,
    'VI',
    'PDF Toolkit',
    ['Merge, split, scrub', '& stamp in 1 click'],
    255,
    easeOutCubic(segmentProgress(localSec, 0, 1.0)),
    '#67E8F9'
  );

  const stage = localSec < 4.5 ? 0 : localSec < 8.5 ? 1 : localSec < 12.2 ? 2 : 3;
  const stageLabels = ['1. MERGE DECK', '2. LASER SPLIT', '3. SCRUB GPS / EXIF', '4. WATERMARK STAMP'];
  const stageColors = ['#38BDF8', '#F472B6', '#FBBF24', '#4ADE80'];

  const mergeFactor = easeInOutCubic(segmentProgress(localSec, 1.2, 4.2));
  const splitFactor = easeInOutCubic(segmentProgress(localSec, 5.0, 7.6));

  // 5 translucent fanned PDF pages
  for (let i = 0; i < 5; i++) {
    const spread = i - 2;
    const fanX = spread * (115 * (1 - mergeFactor * 0.72));
    const fanRot = spread * (0.11 * (1 - mergeFactor * 0.85));
    const splitOffset = stage >= 1 && i > 1 ? splitFactor * 85 : stage >= 1 ? -splitFactor * 85 : 0;

    ctx.save();
    ctx.translate(PROMO_WIDTH / 2 + fanX + splitOffset, 980 + Math.abs(spread) * 22);
    ctx.rotate(fanRot);

    roundRectPath(ctx, -185, -245, 370, 490, 22);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = stageColors[stage];
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 24;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Document lines
    for (let l = 0; l < 9; l++) {
      ctx.fillStyle = l === 0 ? stageColors[stage] : 'rgba(148, 163, 184, 0.35)';
      roundRectPath(ctx, -140, -175 + l * 38, l === 0 ? 180 : l % 3 === 0 ? 210 : 275, l === 0 ? 18 : 11, 6);
      ctx.fill();
    }

    // Metadata tag fading away during stage 2
    if (stage === 2 && i === 2) {
      const scrub = segmentProgress(localSec, 9.0, 11.4);
      ctx.save();
      ctx.globalAlpha = 1 - scrub;
      roundRectPath(ctx, -140, 165, 280, 48, 12);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
      ctx.fill();
      ctx.strokeStyle = '#F87171';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = `700 20px ${MONO_FONT}`;
      ctx.fillStyle = '#FECACA';
      ctx.fillText('GPS: 37.7749, -122.419', 0, 196);
      ctx.restore();
    }

    // Watermark stamp on top sheet in stage 3
    if (stage === 3 && i === 4) {
      const stampIn = easeOutBack(segmentProgress(localSec, 12.2, 13.4));
      ctx.save();
      ctx.rotate(-0.55);
      ctx.scale(stampIn, stampIn);
      roundRectPath(ctx, -170, -40, 340, 80, 12);
      ctx.strokeStyle = '#4ADE80';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.font = `900 34px ${MONO_FONT}`;
      ctx.fillStyle = '#4ADE80';
      ctx.fillText('CONFIDENTIAL', 0, 12);
      ctx.restore();
    }

    ctx.restore();
  }

  // Active Operation Pill
  roundRectPath(ctx, PROMO_WIDTH / 2 - 270, 1410, 540, 86, 43);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fill();
  ctx.strokeStyle = stageColors[stage];
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `800 32px ${MONO_FONT}`;
  ctx.fillStyle = stageColors[stage];
  ctx.fillText(stageLabels[stage], PROMO_WIDTH / 2, 1465);
}

// ============================================================================
// CHAPTER VII (94-110s): LOCAL AI STUDIO HUB
// ============================================================================
function drawAiHubScene(ctx: CanvasRenderingContext2D, localSec: number, globalSec: number) {
  drawVolumetricBackdrop(ctx, globalSec, 0.4, 'indigo');

  drawChapterHeader(
    ctx,
    'VII',
    'Local AI Studio Hub',
    ['Chat, Speech & Voice', 'with zero API keys'],
    255,
    easeOutCubic(segmentProgress(localSec, 0, 1.0)),
    '#A5B4FC'
  );

  const modules = [
    { title: 'AI Chat Assistant', sub: 'Offline Token Stream', color: '#38BDF8', y: 585, delay: 0.4 },
    { title: 'Neural Text-to-Speech', sub: 'Natural Voice Engine', color: '#A855F7', y: 895, delay: 1.8 },
    { title: 'Whisper Speech-to-Text', sub: 'Instant Local Captions', color: '#4ADE80', y: 1205, delay: 3.2 },
  ];

  modules.forEach((m, idx) => {
    const a = easeOutBack(segmentProgress(localSec, m.delay, m.delay + 1.1));
    if (a <= 0.01) return;
    ctx.save();
    ctx.translate(PROMO_WIDTH / 2, m.y + 120);
    ctx.scale(0.9 + 0.1 * a, 0.9 + 0.1 * a);
    ctx.globalAlpha = clamp01(a);

    roundRectPath(ctx, -445, -125, 890, 250, 32);
    ctx.fillStyle = 'rgba(12, 18, 34, 0.94)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = m.color;
    ctx.shadowColor = m.color;
    ctx.shadowBlur = 20;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = 'left';
    ctx.font = `800 38px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(m.title, -395, -52);
    ctx.font = `600 24px ${MONO_FONT}`;
    ctx.fillStyle = m.color;
    ctx.fillText(m.sub.toUpperCase(), -395, -12);

    // Module-specific live animation
    if (idx === 0) {
      const len = Math.floor(((localSec * 14) % 44));
      const preview = 'Summarize this PDF locally without uploading.'.slice(0, Math.max(8, len));
      roundRectPath(ctx, -395, 22, 790, 68, 18);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.fill();
      ctx.font = `600 26px ${DISPLAY_FONT}`;
      ctx.fillStyle = '#E0F2FE';
      ctx.fillText(`"${preview}▌"`, -368, 66);
    } else if (idx === 1) {
      for (let b = 0; b < 26; b++) {
        const amp = Math.abs(Math.sin(globalSec * 6.8 + b * 0.55));
        const bh = 18 + amp * 64;
        roundRectPath(ctx, -390 + b * 30, 56 - bh / 2, 16, bh, 8);
        ctx.fillStyle = b % 2 === 0 ? '#A855F7' : '#C084FC';
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      for (let px = -390; px <= 390; px += 12) {
        const wy = 56 + Math.sin(globalSec * 9 + px * 0.03) * 28 * Math.cos(px * 0.006);
        if (px === -390) ctx.moveTo(px, wy);
        else ctx.lineTo(px, wy);
      }
      ctx.strokeStyle = '#4ADE80';
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    ctx.restore();
  });

  ctx.textAlign = 'center';
  ctx.font = `700 26px ${MONO_FONT}`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('ZERO API KEYS  ·  ZERO SERVERS  ·  100% BROWSER', PROMO_WIDTH / 2, 1565);
}

// ============================================================================
// CHAPTER VIII (110-126s): ZERO-UPLOAD PRIVACY FORTRESS
// ============================================================================
function drawPrivacyScene(ctx: CanvasRenderingContext2D, localSec: number, globalSec: number) {
  drawVolumetricBackdrop(ctx, globalSec, 0.45, 'emerald');

  drawChapterHeader(
    ctx,
    'VIII',
    'Privacy Fortress',
    ['Your files never', 'leave your device'],
    255,
    easeOutCubic(segmentProgress(localSec, 0, 1.0)),
    '#4ADE80'
  );

  const cx = PROMO_WIDTH / 2;
  const cy = 890;

  // Hexagonal energy shield
  ctx.save();
  ctx.translate(cx, cy);
  const pulse = (Math.sin(globalSec * 4) + 1) * 0.5;
  for (let ring = 0; ring < 2; ring++) {
    const r = 215 + ring * 58 + pulse * 10;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2 + globalSec * (ring === 0 ? 0.18 : -0.12);
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = ring === 0 ? '#4ADE80' : 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = ring === 0 ? 5 : 2.5;
    ctx.shadowColor = '#22C55E';
    ctx.shadowBlur = ring === 0 ? 28 : 0;
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  drawPrismLogo(ctx, 0, 0, 180, pulse);
  ctx.restore();

  // Incoming red tracker vectors deflecting off the shield
  const attackers = [
    { angle: -2.4, label: 'CLOUD TRACKER' },
    { angle: -0.7, label: 'DATA BROKER' },
    { angle: 2.6, label: 'REMOTE SERVER' },
    { angle: 0.45, label: 'AD NETWORK' },
  ];
  attackers.forEach((atk, i) => {
    const cyc = (localSec * 0.85 + i * 0.25) % 1;
    const dist = 540 - Math.min(cyc * 1.4, 0.56) * 480;
    const px = cx + Math.cos(atk.angle) * dist;
    const py = cy + Math.sin(atk.angle) * dist;
    const hit = dist < 290;

    ctx.save();
    ctx.strokeStyle = hit ? '#4ADE80' : '#EF4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(atk.angle) * 560, cy + Math.sin(atk.angle) * 560);
    ctx.lineTo(px, py);
    ctx.stroke();

    if (hit) {
      ctx.fillStyle = '#67E8F9';
      ctx.beginPath();
      ctx.arc(px, py, 16 * (1 - (cyc - 0.4) * 1.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  // Giant 0 BYTES UPLOADED counter
  ctx.textAlign = 'center';
  ctx.font = `900 104px ${MONO_FONT}`;
  ctx.fillStyle = '#4ADE80';
  ctx.shadowColor = 'rgba(34, 197, 94, 0.55)';
  ctx.shadowBlur = 32;
  ctx.fillText('0 BYTES', cx, 1320);
  ctx.shadowBlur = 0;
  ctx.font = `800 42px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('UPLOADED · AIRPLANE MODE READY', cx, 1388);

  // 8 Languages badge strip
  roundRectPath(ctx, cx - 420, 1460, 840, 80, 40);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.font = `700 28px ${MONO_FONT}`;
  ctx.fillStyle = '#86EFAC';
  ctx.fillText('EN · TL · 中文 · ES · 日本語 · 한국어 · FR · DE', cx, 1510);
}

// ============================================================================
// CHAPTER IX (126-140s): HYPER-SPEED TOOL MONTAGE
// ============================================================================
function drawMontageScene(ctx: CanvasRenderingContext2D, localSec: number, globalSec: number) {
  const tools = [
    { name: 'VIDEO & GIF', sub: 'Target-MB Bitrate Solver', color: '#38BDF8', icon: 'MP4' },
    { name: 'PHOTO & EXIF', sub: 'WebP, AVIF & GPS Scrub', color: '#4ADE80', icon: 'IMG' },
    { name: 'DESIGN STUDIO', sub: 'Crop, Filters & Templates', color: '#F472B6', icon: 'ART' },
    { name: 'AUDIO EDITOR', sub: 'Trim, Fade & Normalize', color: '#FBBF24', icon: 'WAV' },
    { name: 'CODE & QR UTILS', sub: 'JSON Repair & Generators', color: '#A5B4FC', icon: '</>' },
    { name: 'LOCAL VAULT', sub: 'Saved Offline on Device', color: '#22D3EE', icon: 'BOX' },
  ];

  const perTool = 14 / tools.length;
  const idx = Math.min(tools.length - 1, Math.floor(localSec / perTool));
  const beatT = (localSec % perTool) / perTool;
  const tool = tools[idx];

  drawVolumetricBackdrop(ctx, globalSec, 0.65, idx % 2 === 0 ? 'cyan' : 'indigo');

  // Converging warp lines radiating from center
  ctx.save();
  ctx.translate(PROMO_WIDTH / 2, PROMO_HEIGHT / 2);
  ctx.strokeStyle = tool.color;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + globalSec * 0.4;
    const inner = 190 + (1 - beatT) * 280;
    const outer = inner + 220;
    ctx.globalAlpha = 0.25 + beatT * 0.3;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
    ctx.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
    ctx.stroke();
  }
  ctx.restore();

  // Zoom-punch feature card
  const zoom = 0.8 + 0.28 * easeOutExpo(beatT);
  ctx.save();
  ctx.translate(PROMO_WIDTH / 2, PROMO_HEIGHT / 2 - 20);
  ctx.scale(zoom, zoom);

  roundRectPath(ctx, -390, -290, 780, 580, 48);
  ctx.fillStyle = 'rgba(10, 16, 30, 0.94)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = tool.color;
  ctx.shadowColor = tool.color;
  ctx.shadowBlur = 44;
  ctx.stroke();
  ctx.shadowBlur = 0;

  roundRectPath(ctx, -110, -175, 220, 150, 34);
  ctx.fillStyle = tool.color;
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = `900 58px ${MONO_FONT}`;
  ctx.fillStyle = '#050811';
  ctx.fillText(tool.icon, 0, -78);

  ctx.font = `900 78px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(tool.name, 0, 82);
  ctx.font = `700 34px ${DISPLAY_FONT}`;
  ctx.fillStyle = tool.color;
  ctx.fillText(tool.sub, 0, 150);
  ctx.font = `700 24px ${MONO_FONT}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText(`${idx + 1} / ${tools.length}  ·  ALL INCLUDED FREE`, 0, 226);
  ctx.restore();

  drawAnamorphicFlare(ctx, PROMO_WIDTH / 2, PROMO_HEIGHT / 2 - 20, 1080, clamp01(1 - beatT * 2.2) * 0.8);
}

// ============================================================================
// CHAPTER X (140-150s): GRAND FINALE & CALL TO ACTION
// ============================================================================
function drawCtaFinaleScene(ctx: CanvasRenderingContext2D, localSec: number, globalSec: number) {
  drawVolumetricBackdrop(ctx, globalSec, 0.6, 'cyan');

  const logoIn = easeOutBack(segmentProgress(localSec, 0, 1.4));
  const titleIn = easeOutCubic(segmentProgress(localSec, 0.8, 2.2));
  const btnIn = easeOutBack(segmentProgress(localSec, 1.6, 3.0));
  const pulse = (Math.sin(globalSec * 4.5) + 1) * 0.5;

  drawAnamorphicFlare(ctx, PROMO_WIDTH / 2, 540, 1080, 0.45 + pulse * 0.25);

  ctx.save();
  ctx.translate(PROMO_WIDTH / 2, 540 + Math.sin(globalSec * 2) * 10);
  ctx.scale(logoIn, logoIn);
  drawPrismLogo(ctx, 0, 0, 310, pulse, ((localSec * 0.38) % 1.3));
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = clamp01(titleIn);
  ctx.textAlign = 'center';
  ctx.font = `900 92px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('DropPress', PROMO_WIDTH / 2, 850);
  ctx.font = `700 38px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('Video · PDF · AI Cutout · 3D Studio', PROMO_WIDTH / 2, 924);
  ctx.restore();

  // Giant glowing CTA card
  ctx.save();
  ctx.translate(PROMO_WIDTH / 2, 1135);
  ctx.scale(btnIn * (1 + pulse * 0.022), btnIn * (1 + pulse * 0.022));
  ctx.globalAlpha = clamp01(btnIn);

  roundRectPath(ctx, -445, -104, 890, 208, 38);
  const bg = ctx.createLinearGradient(-445, -104, 445, 104);
  bg.addColorStop(0, '#0891B2');
  bg.addColorStop(0.5, '#2563EB');
  bg.addColorStop(1, '#4F46E5');
  ctx.fillStyle = bg;
  ctx.shadowColor = `rgba(56, 189, 248, ${0.55 + pulse * 0.28})`;
  ctx.shadowBlur = 52;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(224, 242, 254, 0.85)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = `900 58px ${MONO_FONT}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('droppress.vercel.app', 0, 20);
  ctx.restore();

  // Trust badge
  ctx.save();
  ctx.globalAlpha = clamp01(btnIn);
  roundRectPath(ctx, PROMO_WIDTH / 2 - 385, 1340, 770, 96, 48);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.72)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = `800 33px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#86EFAC';
  ctx.fillText('100% Free & Offline · Zero Uploads', PROMO_WIDTH / 2, 1399);
  ctx.restore();

  // Final micro-credits
  ctx.save();
  ctx.globalAlpha = clamp01(titleIn);
  ctx.textAlign = 'center';
  ctx.font = `700 25px ${MONO_FONT}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText('NO SIGNUP · NO WATERMARKS · NO CLOUD · FOREVER LOCAL', PROMO_WIDTH / 2, 1575);
  ctx.restore();

  // Fade to obsidian cleanly in the final 0.8s
  if (localSec > 9.1) {
    const fadeOut = easeInCubic(segmentProgress(localSec, 9.1, 10.0));
    ctx.fillStyle = `rgba(3, 5, 10, ${fadeOut})`;
    ctx.fillRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT);
  }
}

function drawTopTimelineBar(ctx: CanvasRenderingContext2D, globalSec: number) {
  const padX = 48;
  const barY = 66;
  const gap = 8;
  const count = PROMO_SCENES.length;
  const segW = (PROMO_WIDTH - padX * 2 - gap * (count - 1)) / count;

  PROMO_SCENES.forEach((scene, i) => {
    const sx = padX + i * (segW + gap);
    roundRectPath(ctx, sx, barY, segW, 7, 3.5);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fill();

    const p = segmentProgress(globalSec, scene.startSec, scene.endSec);
    if (p > 0) {
      roundRectPath(ctx, sx, barY, Math.max(7, segW * p), 7, 3.5);
      ctx.fillStyle = '#38BDF8';
      ctx.fill();
    }
  });
}

function drawSyncedCaptions(ctx: CanvasRenderingContext2D, globalSec: number) {
  const active = resolveActiveCue(globalSec);
  if (!active) return;

  const { cue, activeWordIndex } = active;
  const fadeIn = easeOutCubic(segmentProgress(globalSec, cue.startSec, cue.startSec + 0.35));
  const fadeOut = 1 - easeInCubic(segmentProgress(globalSec, cue.endSec - 0.35, cue.endSec));
  const alpha = clamp01(Math.min(fadeIn, fadeOut));
  if (alpha <= 0.01) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `700 32px ${DISPLAY_FONT}`;

  const lines = splitCaptionLines(cue.words, 36).slice(0, 3);
  const lineHeight = 46;
  const padX = 44;
  const padY = 26;
  const boxH = lines.length * lineHeight + padY * 2;
  const boxW = 940;
  const boxX = (PROMO_WIDTH - boxW) / 2;
  const boxY = 1835 - boxH;

  // Frosted obsidian subtitle bar
  roundRectPath(ctx, boxX, boxY, boxW, boxH, 28);
  ctx.fillStyle = 'rgba(7, 11, 22, 0.86)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 24;
  ctx.stroke();
  ctx.shadowBlur = 0;

  let runningWordIdx = 0;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  lines.forEach((lineWords, lineIdx) => {
    const lineText = lineWords.join(' ');
    const lineWidth = ctx.measureText(lineText).width;
    let cursorX = PROMO_WIDTH / 2 - lineWidth / 2;
    const baselineY = boxY + padY + lineHeight * (lineIdx + 0.5);

    lineWords.forEach((word, wIdx) => {
      const isCurrent = runningWordIdx === activeWordIndex;
      const isSpoken = runningWordIdx < activeWordIndex;
      const chunk = wIdx === lineWords.length - 1 ? word : `${word} `;
      const chunkW = ctx.measureText(chunk).width;

      if (isCurrent) {
        const wordOnlyW = ctx.measureText(word).width;
        roundRectPath(ctx, cursorX - 6, baselineY - 21, wordOnlyW + 12, 42, 10);
        ctx.fillStyle = 'rgba(6, 182, 212, 0.28)';
        ctx.fill();
        ctx.fillStyle = '#67E8F9';
      } else if (isSpoken) {
        ctx.fillStyle = '#F8FAFC';
      } else {
        ctx.fillStyle = 'rgba(203, 213, 225, 0.68)';
      }

      ctx.fillText(word, cursorX, baselineY);
      cursorX += chunkW;
      runningWordIdx += 1;
    });
  });

  // Subtle top-center "CC" dot marker when narration is active
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

export function renderPromoFrame(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  options?: { showCaptions?: boolean }
): void {
  const showCaptions = options?.showCaptions ?? true;
  const active = resolvePromoScene(timeSec);
  ctx.save();
  ctx.clearRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT);

  switch (active.scene.id) {
    case 'overture':
      drawOvertureScene(ctx, active.localSec, active.globalSec);
      break;
    case 'shatter':
      drawShatterScene(ctx, active.localSec, active.globalSec);
      break;
    case 'video':
      drawVideoEngineScene(ctx, active.localSec, active.globalSec);
      break;
    case 'bgremove':
      drawBgRemoveScene(ctx, active.localSec, active.globalSec);
      break;
    case 'studio3d':
      drawStudio3dScene(ctx, active.localSec, active.globalSec);
      break;
    case 'pdf':
      drawPdfScene(ctx, active.localSec, active.globalSec);
      break;
    case 'aihub':
      drawAiHubScene(ctx, active.localSec, active.globalSec);
      break;
    case 'privacy':
      drawPrivacyScene(ctx, active.localSec, active.globalSec);
      break;
    case 'montage':
      drawMontageScene(ctx, active.localSec, active.globalSec);
      break;
    case 'cta':
      drawCtaFinaleScene(ctx, active.localSec, active.globalSec);
      break;
  }

  // Subtle chromatic flash transition at chapter cuts
  if (active.index > 0 && active.localSec < 0.28) {
    const t = 1 - active.localSec / 0.28;
    drawChromaticFlash(ctx, t * 0.85);
  }

  drawHudScanlines(ctx, active.globalSec);
  drawTopTimelineBar(ctx, active.globalSec);
  if (showCaptions) {
    drawSyncedCaptions(ctx, active.globalSec);
  }
  ctx.restore();
}
