import {
  ORBIT_RING_VERTICES,
  PRISM_EDGES,
  PRISM_FACES,
  PRISM_VERTICES,
  PROMO_HEIGHT,
  PROMO_WIDTH,
  clamp01,
  easeInCubic,
  easeInOutCubic,
  easeOutBack,
  easeOutCubic,
  easeOutExpo,
  projectPrismVertex,
} from './promoTimeline';
import {
  resolveScheduledCaption,
  resolveShortsStage,
  type ScheduledNarrationBeat,
} from './promoNarration';
import { splitCaptionLines } from './promoVoiceover';

const DISPLAY_FONT = '"Plus Jakarta Sans", "DM Sans", system-ui, -apple-system, sans-serif';
const MONO_FONT = '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace';

function rr(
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

function drawDropPressLogo(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 64;
  ctx.scale(s, s);
  rr(ctx, -30, -30, 60, 60, 16);
  ctx.fillStyle = '#090D16';
  ctx.fill();
  const bd = ctx.createLinearGradient(-28, -28, 28, 28);
  bd.addColorStop(0, '#06B6D4');
  bd.addColorStop(1, '#6366F1');
  ctx.strokeStyle = bd;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, -19.5);
  ctx.bezierCurveTo(0, -19.5, -14, -4, -14, 5.5);
  ctx.bezierCurveTo(-14, 13.23, -7.73, 19.5, 0, 19.5);
  ctx.closePath();
  ctx.fillStyle = '#06B6D4';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, -19.5);
  ctx.bezierCurveTo(0, -19.5, 14, -4, 14, 5.5);
  ctx.bezierCurveTo(14, 13.23, 7.73, 19.5, 0, 19.5);
  ctx.closePath();
  ctx.fillStyle = '#6366F1';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(9, 4.5);
  ctx.lineTo(0, 12.5);
  ctx.lineTo(-9, 4.5);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.24)';
  ctx.fill();
  ctx.restore();
}

function drawCursor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  clickRipple = 0
) {
  ctx.save();
  ctx.translate(x, y);

  if (clickRipple > 0 && clickRipple < 1) {
    ctx.beginPath();
    ctx.arc(0, 0, 12 + clickRipple * 58, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(103, 232, 249, ${1 - clickRipple})`;
    ctx.lineWidth = 6 * (1 - clickRipple);
    ctx.stroke();
  }

  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 44);
  ctx.lineTo(12, 34);
  ctx.lineTo(22, 52);
  ctx.lineTo(31, 47);
  ctx.lineTo(21, 29);
  ctx.lineTo(35, 29);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#090D16';
  ctx.stroke();
  ctx.restore();
}

function drawShortsBackdrop(ctx: CanvasRenderingContext2D, timeSec: number, tint: 'cyan' | 'red' | 'emerald' = 'cyan') {
  ctx.fillStyle = '#060A12';
  ctx.fillRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT);

  const c1 = tint === 'red' ? '239, 68, 68' : tint === 'emerald' ? '16, 185, 129' : '6, 182, 212';
  const g1 = ctx.createRadialGradient(260 + Math.sin(timeSec * 0.7) * 90, 340, 40, 260, 340, 760);
  g1.addColorStop(0, `rgba(${c1}, 0.28)`);
  g1.addColorStop(1, 'rgba(6, 10, 18, 0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT);

  const g2 = ctx.createRadialGradient(840, 1480 + Math.cos(timeSec * 0.6) * 80, 60, 840, 1480, 820);
  g2.addColorStop(0, 'rgba(99, 102, 241, 0.26)');
  g2.addColorStop(1, 'rgba(6, 10, 18, 0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT);

  // Subtle grid lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
  ctx.lineWidth = 1;
  for (let x = 0; x <= PROMO_WIDTH; x += 72) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, PROMO_HEIGHT);
    ctx.stroke();
  }
  for (let y = 0; y <= PROMO_HEIGHT; y += 72) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(PROMO_WIDTH, y);
    ctx.stroke();
  }
}

function drawTopBannerText(ctx: CanvasRenderingContext2D, kicker: string, headline: string, color = '#38BDF8', appear = 1) {
  ctx.save();
  ctx.globalAlpha = clamp01(appear);
  ctx.translate(0, (1 - easeOutCubic(appear)) * 28);
  ctx.textAlign = 'center';

  ctx.font = `800 24px ${MONO_FONT}`;
  ctx.fillStyle = color;
  ctx.fillText(kicker.toUpperCase(), PROMO_WIDTH / 2, 165);

  ctx.font = `900 62px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 16;
  ctx.fillText(headline, PROMO_WIDTH / 2, 244);
  ctx.shadowBlur = 0;
  ctx.restore();
}

/**
 * Draws the REAL DropPress Browser Frame (exact Obsidian UI shell, URL bar, header, icon rail)
 * so viewers immediately recognize the live website!
 */
function drawBrowserShell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  activeRailIndex: number,
  urlPath = 'droppress.vercel.app',
  airplaneActive = false
): { contentX: number; contentY: number; contentW: number; contentH: number } {
  ctx.save();
  // Window drop shadow
  rr(ctx, x, y, w, h, 30);
  ctx.fillStyle = '#0B0F17';
  ctx.shadowColor = 'rgba(6, 182, 212, 0.24)';
  ctx.shadowBlur = 46;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.26)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Clip inside rounded window
  rr(ctx, x, y, w, h, 30);
  ctx.clip();

  // Chrome Address Bar
  ctx.fillStyle = '#0F1522';
  ctx.fillRect(x, y, w, 64);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(x, y + 63, w, 1.5);

  // macOS traffic lights
  ['#EF4444', '#F59E0B', '#22C55E'].forEach((c, i) => {
    ctx.beginPath();
    ctx.arc(x + 30 + i * 24, y + 32, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  });

  // URL pill
  rr(ctx, x + 124, y + 14, w - 168, 36, 12);
  ctx.fillStyle = '#070B12';
  ctx.fill();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = `600 19px ${MONO_FONT}`;
  ctx.fillStyle = '#4ADE80';
  ctx.fillText('🔒', x + 142, y + 39);
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(urlPath, x + 174, y + 39);

  // REAL DropPress Header Bar
  const hy = y + 64;
  ctx.fillStyle = '#0C111B';
  ctx.fillRect(x, hy, w, 66);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fillRect(x, hy + 65, w, 1.5);

  drawDropPressLogo(ctx, x + 40, hy + 33, 38);
  ctx.textAlign = 'left';
  ctx.font = `800 22px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('DropPress', x + 68, hy + 40);
  ctx.font = `500 18px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#64748B';
  ctx.fillText('/ Media Studio', x + 186, hy + 40);

  // Real Green "0 Bytes Uploaded" pill in Header
  const badgeW = airplaneActive ? 316 : 268;
  rr(ctx, x + w - badgeW - 18, hy + 16, badgeW, 34, 17);
  ctx.fillStyle = airplaneActive ? 'rgba(16, 185, 129, 0.26)' : 'rgba(16, 185, 129, 0.14)';
  ctx.fill();
  ctx.strokeStyle = airplaneActive ? '#4ADE80' : 'rgba(74, 222, 128, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x + w - badgeW, hy + 33, 5, 0, Math.PI * 2);
  ctx.fillStyle = '#4ADE80';
  ctx.fill();
  ctx.font = `700 15px ${MONO_FONT}`;
  ctx.fillStyle = '#86EFAC';
  ctx.fillText(
    airplaneActive ? 'AIRPLANE MODE · 0 BYTES SENT' : '0 Bytes Uploaded · Local',
    x + w - badgeW + 14,
    hy + 38
  );

  // REAL Left Icon Rail
  const railW = 78;
  const bodyY = hy + 66;
  const bodyH = h - 130;
  ctx.fillStyle = '#090D16';
  ctx.fillRect(x, bodyY, railW, bodyH);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(x + railW - 1, bodyY, 1.5, bodyH);

  const railLabels = ['⌂', '▶', 'PDF', '◈', '3D', 'AI'];
  railLabels.forEach((lbl, idx) => {
    const ry = bodyY + 26 + idx * 82;
    const isActive = idx === activeRailIndex;
    if (isActive) {
      rr(ctx, x + 12, ry, 54, 54, 14);
      ctx.fillStyle = 'rgba(6, 182, 212, 0.22)';
      ctx.fill();
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      rr(ctx, x + 12, ry, 54, 54, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.font = `800 ${lbl.length > 1 ? 15 : 22}px ${MONO_FONT}`;
    ctx.fillStyle = isActive ? '#67E8F9' : '#64748B';
    ctx.fillText(lbl, x + 39, ry + 34);
  });

  ctx.restore();
  return {
    contentX: x + railW,
    contentY: bodyY,
    contentW: w - railW,
    contentH: bodyH,
  };
}

function drawHeadphonesGraphic(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale: number, glow: boolean) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  if (glow) {
    ctx.shadowColor = 'rgba(56, 189, 248, 0.65)';
    ctx.shadowBlur = 24;
  }
  ctx.beginPath();
  ctx.arc(0, -14, 110, Math.PI, 0, false);
  ctx.lineWidth = 28;
  ctx.strokeStyle = glow ? '#38BDF8' : '#E2E8F0';
  ctx.lineCap = 'round';
  ctx.stroke();

  [-136, 84].forEach((ex, side) => {
    rr(ctx, ex, -18, 54, 128, 24);
    ctx.fillStyle = '#1E293B';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = side === 0 ? '#67E8F9' : '#A5B4FC';
    ctx.stroke();
  });
  ctx.restore();
}

function drawChecker(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cell = 24) {
  for (let r = 0; r * cell < h; r++) {
    for (let c = 0; c * cell < w; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#1E293B' : '#0F172A';
      ctx.fillRect(x + c * cell, y + r * cell, cell, cell);
    }
  }
}

function drawHookAdsStage(ctx: CanvasRenderingContext2D, p: number, timeSec: number) {
  drawShortsBackdrop(ctx, timeSec, p > 0.72 ? 'cyan' : 'red');

  drawTopBannerText(
    ctx,
    'Tired of sketchy sites?',
    'Stop Uploading Files',
    p > 0.72 ? '#38BDF8' : '#F87171',
    easeOutCubic(clamp01(p * 4))
  );

  // Chaotic pop-up ad spam cards piling up
  const ads = [
    { x: 320, y: 540, w: 500, h: 170, title: 'POP-UP AD #1', body: 'FREE CONVERTER!! WAIT 45s', col: '#F59E0B', rot: -0.08, t: 0.05 },
    { x: 685, y: 695, w: 530, h: 175, title: 'UPGRADE REQUIRED', body: 'Pay $12/mo to remove watermark', col: '#EF4444', rot: 0.06, t: 0.16 },
    { x: 360, y: 890, w: 510, h: 185, title: 'ERROR: TOO LARGE', body: 'Discord limit is 10.00 MB!', col: '#EC4899', rot: -0.05, t: 0.28 },
    { x: 640, y: 1120, w: 530, h: 175, title: 'UPLOADING 99%...', body: 'Your private file is on a server', col: '#A855F7', rot: 0.07, t: 0.42 },
  ];

  const slamAway = easeInCubic(clamp01((p - 0.68) / 0.26));
  ads.forEach((ad, idx) => {
    const a = easeOutBack(clamp01((p - ad.t) / 0.18));
    if (a <= 0.01) return;
    ctx.save();
    const flyX = slamAway * (idx % 2 === 0 ? -780 : 780);
    const flyY = slamAway * -240;
    ctx.translate(ad.x + flyX, ad.y + flyY);
    ctx.rotate(ad.rot + slamAway * (idx % 2 === 0 ? -0.6 : 0.6));
    ctx.scale(a, a);
    ctx.globalAlpha = clamp01(a * (1 - slamAway * 0.9));

    rr(ctx, -ad.w / 2, -ad.h / 2, ad.w, ad.h, 24);
    ctx.fillStyle = '#141926';
    ctx.fill();
    ctx.strokeStyle = ad.col;
    ctx.lineWidth = 4;
    ctx.shadowColor = ad.col;
    ctx.shadowBlur = 24;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Fake header bar with close X
    ctx.fillStyle = ad.col;
    rr(ctx, -ad.w / 2 + 16, -ad.h / 2 + 16, 176, 30, 8);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = `800 16px ${MONO_FONT}`;
    ctx.fillStyle = '#070A12';
    ctx.fillText(ad.title, -ad.w / 2 + 28, -ad.h / 2 + 36, 154);

    ctx.font = `800 25px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(ad.body, -ad.w / 2 + 24, 24, ad.w - 48);
    ctx.restore();
  });

  // Big crisp X slam at peak
  if (p > 0.56 && p < 0.95) {
    const xp = easeOutBack(clamp01((p - 0.56) / 0.14));
    ctx.save();
    ctx.translate(PROMO_WIDTH / 2, 860);
    ctx.scale(xp, xp);
    ctx.globalAlpha = 1 - slamAway * 0.6;
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 36;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(239, 68, 68, 0.8)';
    ctx.shadowBlur = 32;
    ctx.beginPath();
    ctx.moveTo(-165, -165);
    ctx.lineTo(165, 165);
    ctx.moveTo(165, -165);
    ctx.lineTo(-165, 165);
    ctx.stroke();
    ctx.restore();
  }
}

function drawRealHomeStage(ctx: CanvasRenderingContext2D, p: number, timeSec: number) {
  drawShortsBackdrop(ctx, timeSec, 'cyan');
  drawTopBannerText(ctx, 'Meet DropPress', '100% Offline Studio', '#38BDF8', easeOutCubic(clamp01(p * 4)));

  const zoom = 0.92 + 0.08 * easeOutExpo(clamp01(p * 2.5));
  ctx.save();
  ctx.translate(PROMO_WIDTH / 2, 920);
  ctx.scale(zoom, zoom);
  ctx.translate(-PROMO_WIDTH / 2, -920);

  const area = drawBrowserShell(ctx, 56, 330, 968, 1140, 0, 'droppress.vercel.app');

  // Authentic Home Hero inside browser content area
  const cx = area.contentX + area.contentW / 2;
  ctx.textAlign = 'center';
  ctx.font = `800 38px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('Drop, paste (Ctrl+V), or pick a task', cx, area.contentY + 95);
  ctx.font = `600 26px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#67E8F9';
  ctx.fillText('— 100% offline on your device', cx, area.contentY + 136);

  // Real CTA button
  rr(ctx, cx - 195, area.contentY + 170, 390, 66, 18);
  const bg = ctx.createLinearGradient(cx - 195, 0, cx + 195, 0);
  bg.addColorStop(0, '#06B6D4');
  bg.addColorStop(1, '#3B82F6');
  ctx.fillStyle = bg;
  ctx.shadowColor = 'rgba(6, 182, 212, 0.45)';
  ctx.shadowBlur = 22;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.font = `800 24px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Choose a file from device', cx, area.contentY + 211);

  // Real "Most Popular" 2x3 Tool Cards Grid
  ctx.textAlign = 'left';
  ctx.font = `700 20px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('Most Popular', area.contentX + 36, area.contentY + 292);

  const cards = [
    { title: 'Shrink Video', sub: 'Under 10MB fast', icon: '▶', col: '#38BDF8' },
    { title: 'BG Remover', sub: 'Local AI cutout', icon: '◈', col: '#22D3EE' },
    { title: 'Convert Photos', sub: 'WebP & EXIF scrub', icon: '▣', col: '#4ADE80' },
    { title: 'Merge PDFs', sub: 'Split & watermark', icon: 'PDF', col: '#F472B6' },
    { title: '3D Studio', sub: 'Image to .GLB mesh', icon: '3D', col: '#A5B4FC' },
    { title: 'AI Studio Hub', sub: 'Chat, TTS & Whisper', icon: 'AI', col: '#FBBF24' },
  ];

  const hoveredIdx = Math.min(5, Math.floor(p * 6));
  const cw = 398;
  const ch = 122;
  cards.forEach((card, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const tx = area.contentX + 34 + col * (cw + 22);
    const ty = area.contentY + 318 + row * (ch + 20);
    const isHov = i === hoveredIdx;

    rr(ctx, tx, ty, cw, ch, 20);
    ctx.fillStyle = isHov ? 'rgba(15, 29, 48, 0.96)' : 'rgba(17, 24, 39, 0.88)';
    ctx.fill();
    ctx.strokeStyle = isHov ? card.col : 'rgba(255,255,255,0.08)';
    ctx.lineWidth = isHov ? 3 : 1.5;
    ctx.stroke();

    rr(ctx, tx + 20, ty + 28, 66, 66, 16);
    ctx.fillStyle = `${card.col}26`;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = `800 ${card.icon.length > 1 ? 20 : 28}px ${MONO_FONT}`;
    ctx.fillStyle = card.col;
    ctx.fillText(card.icon, tx + 53, ty + 70);

    ctx.textAlign = 'left';
    ctx.font = `800 24px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(card.title, tx + 104, ty + 56);
    ctx.font = `500 18px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(card.sub, tx + 104, ty + 88);
  });

  // Real Live Studio Preview bar below cards
  const wy = area.contentY + 762;
  rr(ctx, area.contentX + 34, wy, 818, 190, 22);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(74, 222, 128, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = `800 24px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('Discord & Email Video Gauge', area.contentX + 68, wy + 56);
  rr(ctx, area.contentX + 68, wy + 80, 750, 28, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  rr(ctx, area.contentX + 68, wy + 80, 750 * 0.81, 28, 14);
  ctx.fillStyle = '#22C55E';
  ctx.fill();
  ctx.font = `700 22px ${MONO_FONT}`;
  ctx.fillStyle = '#86EFAC';
  ctx.fillText('48.0 MB → 9.2 MB  ·  -81% Ready  ·  Target-MB Bitrate Solver', area.contentX + 68, wy + 150);

  // Cursor gliding over hovered card
  const hCol = hoveredIdx % 2;
  const hRow = Math.floor(hoveredIdx / 2);
  const curX = area.contentX + 230 + hCol * (cw + 22);
  const curY = area.contentY + 382 + hRow * (ch + 20);
  drawCursor(ctx, curX, curY, (p * 6) % 1);

  ctx.restore();
}

function drawRealVideoStage(ctx: CanvasRenderingContext2D, p: number, timeSec: number) {
  const shrinkP = easeInOutCubic(clamp01((p - 0.18) / 0.56));
  const done = shrinkP >= 0.99;
  const mb = (48.2 - (48.2 - 8.9) * shrinkP).toFixed(1);

  drawShortsBackdrop(ctx, timeSec, done ? 'emerald' : 'cyan');
  drawTopBannerText(
    ctx,
    'Discord 10MB Shrinker',
    done ? '48 MB → 8.9 MB in 0.3s' : 'Shrinking Locally...',
    done ? '#4ADE80' : '#38BDF8',
    1
  );

  const area = drawBrowserShell(ctx, 56, 330, 968, 1140, 1, 'droppress.vercel.app/?tool=video-shrink');

  // Top Queue Card
  const qx = area.contentX + 34;
  const qy = area.contentY + 56;
  const qw = 818;
  rr(ctx, qx, qy, qw, 240, 26);
  ctx.fillStyle = done ? 'rgba(10, 38, 28, 0.96)' : 'rgba(17, 25, 42, 0.96)';
  ctx.fill();
  ctx.strokeStyle = done ? '#4ADE80' : '#38BDF8';
  ctx.lineWidth = 3;
  ctx.stroke();

  rr(ctx, qx + 30, qy + 42, 116, 116, 22);
  ctx.fillStyle = done ? '#16A34A' : '#0284C7';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = `900 32px ${MONO_FONT}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('MP4', qx + 88, qy + 112);

  ctx.textAlign = 'left';
  ctx.font = `800 36px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText('clip_4k_gameplay.mp4', qx + 174, qy + 84);
  ctx.font = `800 42px ${MONO_FONT}`;
  ctx.fillStyle = done ? '#4ADE80' : '#F87171';
  ctx.fillText(`${mb} MB`, qx + 174, qy + 142);

  if (done) {
    rr(ctx, qx + qw - 265, qy + 100, 232, 48, 24);
    ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
    ctx.fill();
    ctx.strokeStyle = '#4ADE80';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `800 22px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#86EFAC';
    ctx.fillText('Discord Ready ✓', qx + qw - 149, qy + 132);
  }

  // Real Queue Progress Bar
  rr(ctx, qx + 30, qy + 184, qw - 60, 26, 13);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  rr(ctx, qx + 30, qy + 184, Math.max(26, (qw - 60) * shrinkP), 26, 13);
  const pg = ctx.createLinearGradient(qx + 30, 0, qx + qw - 30, 0);
  pg.addColorStop(0, '#06B6D4');
  pg.addColorStop(1, '#22C55E');
  ctx.fillStyle = pg;
  ctx.fill();

  // Real Inspector Preset Panel inside browser
  const iy = qy + 290;
  rr(ctx, qx, iy, qw, 560, 26);
  ctx.fillStyle = 'rgba(13, 19, 32, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = `700 22px ${MONO_FONT}`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('INSPECTOR  ·  TARGET SIZE PRESETS', qx + 34, iy + 54);

  const presets = [
    { label: 'Discord < 10 MB', sub: 'Target 9.6 MB', active: true },
    { label: 'Email < 25 MB', sub: 'Target 24 MB', active: false },
    { label: 'Web Hero < 500 KB', sub: 'Fast load', active: false },
  ];
  presets.forEach((pr, idx) => {
    const px = qx + 34 + idx * 256;
    rr(ctx, px, iy + 88, 238, 108, 18);
    ctx.fillStyle = pr.active ? 'rgba(6, 182, 212, 0.22)' : 'rgba(255,255,255,0.03)';
    ctx.fill();
    ctx.strokeStyle = pr.active ? '#38BDF8' : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = pr.active ? 3 : 1.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = `800 22px ${DISPLAY_FONT}`;
    ctx.fillStyle = pr.active ? '#E0F2FE' : '#CBD5E1';
    ctx.fillText(pr.label, px + 119, iy + 134);
    ctx.font = `600 18px ${MONO_FONT}`;
    ctx.fillStyle = pr.active ? '#67E8F9' : '#64748B';
    ctx.fillText(pr.sub, px + 119, iy + 168);
  });

  // Big Summary Metrics
  const my = iy + 275;
  const stats = [
    { k: 'BEFORE', v: '48.2 MB', c: '#F87171' },
    { k: 'AFTER', v: `${mb} MB`, c: done ? '#4ADE80' : '#38BDF8' },
    { k: 'SAVED', v: `-${Math.round((1 - Number(mb) / 48.2) * 100)}%`, c: '#A5B4FC' },
  ];
  stats.forEach((st, i) => {
    const sx = qx + 150 + i * 260;
    ctx.textAlign = 'center';
    ctx.font = `700 20px ${MONO_FONT}`;
    ctx.fillStyle = '#64748B';
    ctx.fillText(st.k, sx, my);
    ctx.font = `900 46px ${MONO_FONT}`;
    ctx.fillStyle = st.c;
    ctx.fillText(st.v, sx, my + 56);
  });

  // Real Download button
  rr(ctx, qx + 34, iy + 410, qw - 68, 92, 22);
  ctx.fillStyle = done ? '#16A34A' : '#1E293B';
  ctx.fill();
  ctx.font = `800 30px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(done ? 'Download clip_4k_discord.mp4 (8.9 MB)' : 'Compressing locally...', qx + qw / 2, iy + 466);

  // Cursor clicking Discord preset then bottom-right edge of Download button (keeps text crisp)
  const clickT = p < 0.25 ? p / 0.25 : 0;
  const curX = p < 0.65 ? qx + 215 : qx + qw - 76;
  const curY = p < 0.65 ? iy + 180 : iy + 482;
  drawCursor(ctx, curX, curY, done ? clamp01((p - 0.78) * 3) : clickT);
}

function drawRealBgStage(ctx: CanvasRenderingContext2D, p: number, timeSec: number) {
  drawShortsBackdrop(ctx, timeSec, 'cyan');
  drawTopBannerText(ctx, 'Local AI Eraser', '1-Click BG Removal', '#22D3EE', 1);

  const area = drawBrowserShell(ctx, 56, 330, 968, 1140, 3, 'droppress.vercel.app/?tool=bg-remove');

  const cx = area.contentX + 34;
  const cy = area.contentY + 56;
  const cw = 818;
  const ch = 640;
  const wipe = 0.14 + 0.72 * easeInOutCubic(clamp01((p - 0.1) / 0.78));
  const wipeX = cx + cw * wipe;

  ctx.save();
  rr(ctx, cx, cy, cw, ch, 26);
  ctx.clip();

  // Original noisy backdrop
  const bg = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
  bg.addColorStop(0, '#5B324C');
  bg.addColorStop(1, '#2B3A4D');
  ctx.fillStyle = bg;
  ctx.fillRect(cx, cy, cw, ch);
  ctx.fillStyle = 'rgba(251,191,36,0.28)';
  ctx.beginPath();
  ctx.arc(cx + 190, cy + 160, 110, 0, Math.PI * 2);
  ctx.fill();
  drawHeadphonesGraphic(ctx, cx + cw / 2, cy + ch / 2 + 20, 1.35, false);

  // Right cutout side
  ctx.save();
  ctx.beginPath();
  ctx.rect(wipeX, cy, cx + cw - wipeX, ch);
  ctx.clip();
  drawChecker(ctx, cx, cy, cw, ch, 28);
  drawHeadphonesGraphic(ctx, cx + cw / 2, cy + ch / 2 + 20, 1.35, true);
  ctx.restore();

  // Split divider handle
  ctx.strokeStyle = '#67E8F9';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(wipeX, cy);
  ctx.lineTo(wipeX, cy + ch);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(wipeX, cy + ch / 2, 26, 0, Math.PI * 2);
  ctx.fillStyle = '#090D16';
  ctx.fill();
  ctx.strokeStyle = '#67E8F9';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.restore();

  rr(ctx, cx, cy, cw, ch, 26);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Real backdrop swatch chips below
  const swY = cy + ch + 52;
  ctx.textAlign = 'left';
  ctx.font = `700 22px ${MONO_FONT}`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('STUDIO BACKDROP  ·  RMBG-1.4 ONNX LOCAL', cx, swY);
  ['Transparent PNG', 'Cyber Cyan', 'Obsidian', 'Pure White'].forEach((lbl, i) => {
    const sx = cx + i * 208;
    rr(ctx, sx, swY + 26, 194, 72, 18);
    ctx.fillStyle = i === 0 ? 'rgba(6, 182, 212, 0.22)' : 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = i === 0 ? '#38BDF8' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = i === 0 ? 3 : 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `700 18px ${DISPLAY_FONT}`;
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(lbl, sx + 97, swY + 70);
  });

  drawCursor(ctx, wipeX + 8, cy + ch / 2 + 12, 0);
}

function drawReal3dStage(ctx: CanvasRenderingContext2D, p: number, timeSec: number) {
  drawShortsBackdrop(ctx, timeSec, 'cyan');
  drawTopBannerText(ctx, '3D Studio Viewport', 'Images → 3D Models', '#A5B4FC', 1);

  const area = drawBrowserShell(ctx, 56, 330, 968, 1140, 4, 'droppress.vercel.app/?tool=3d-studio');
  const cx = area.contentX + 34;
  const cy = area.contentY + 56;
  const cw = 818;
  const ch = 660;

  rr(ctx, cx, cy, cw, ch, 26);
  ctx.fillStyle = '#070B16';
  ctx.fill();
  ctx.strokeStyle = 'rgba(129, 140, 248, 0.5)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const centerX = cx + cw / 2;
  const centerY = cy + ch / 2;
  const rotY = p * 3.8 + timeSec * 0.6;
  const rotX = 0.28;

  const ring = ORBIT_RING_VERTICES.map((v) => projectPrismVertex(v, -rotY * 0.7, rotX + 0.35, centerX, centerY, 155));
  ctx.strokeStyle = 'rgba(103, 232, 249, 0.5)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ring.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.closePath();
  ctx.stroke();

  const pts = PRISM_VERTICES.map((v) => projectPrismVertex(v, rotY, rotX, centerX, centerY, 155));
  const faces = PRISM_FACES.map((f, idx) => ({
    f,
    idx,
    z: (pts[f[0]].z + pts[f[1]].z + pts[f[2]].z) / 3,
  })).sort((a, b) => a.z - b.z);
  faces.forEach(({ f, idx, z }) => {
    const l = clamp01((z + 1.4) / 2.6);
    ctx.beginPath();
    ctx.moveTo(pts[f[0]].x, pts[f[0]].y);
    ctx.lineTo(pts[f[1]].x, pts[f[1]].y);
    ctx.lineTo(pts[f[2]].x, pts[f[2]].y);
    ctx.closePath();
    ctx.fillStyle = idx % 2 === 0 ? `rgba(6,182,212,${0.45 + l * 0.5})` : `rgba(99,102,241,${0.45 + l * 0.5})`;
    ctx.fill();
  });
  ctx.strokeStyle = 'rgba(224,242,254,0.6)';
  ctx.lineWidth = 2;
  PRISM_EDGES.forEach(([a, b]) => {
    ctx.beginPath();
    ctx.moveTo(pts[a].x, pts[a].y);
    ctx.lineTo(pts[b].x, pts[b].y);
    ctx.stroke();
  });

  // Export .GLB button
  rr(ctx, cx, cy + ch + 46, cw, 102, 22);
  ctx.fillStyle = '#4F46E5';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = `800 32px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Export 360° Model (.GLB / .OBJ / .STL)', centerX, cy + ch + 108);

  drawCursor(ctx, cx + cw - 52, cy + ch + 116, clamp01((p - 0.55) * 3));
}

function drawRealPdfStage(ctx: CanvasRenderingContext2D, p: number, timeSec: number) {
  drawShortsBackdrop(ctx, timeSec, 'cyan');
  drawTopBannerText(ctx, 'PDF Toolkit', 'Merge PDFs Locally', '#F472B6', 1);

  const area = drawBrowserShell(ctx, 56, 330, 968, 1140, 2, 'droppress.vercel.app/?tool=pdf-tools');
  const cx = area.contentX + 34;
  const cy = area.contentY + 60;
  const mergeT = easeInOutCubic(clamp01((p - 0.25) / 0.5));

  ['contract.pdf', 'invoice.pdf', 'appendix.pdf'].forEach((name, i) => {
    const px = cx + 30 + i * (260 - mergeT * 130);
    const py = cy + 60 + i * 24;
    rr(ctx, px, py, 240, 320, 20);
    ctx.fillStyle = '#111827';
    ctx.fill();
    ctx.strokeStyle = mergeT > 0.7 ? '#4ADE80' : '#F472B6';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (let l = 0; l < 6; l++) {
      ctx.fillStyle = l === 0 ? '#F472B6' : 'rgba(148,163,184,0.35)';
      rr(ctx, px + 26, py + 44 + l * 34, l === 0 ? 120 : 184, 12, 6);
      ctx.fill();
    }
    ctx.textAlign = 'center';
    ctx.font = `700 20px ${MONO_FONT}`;
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(name, px + 120, py + 286);
  });

  rr(ctx, cx, cy + 480, 818, 108, 24);
  ctx.fillStyle = mergeT > 0.85 ? '#16A34A' : '#DB2777';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = `800 32px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(mergeT > 0.85 ? 'Merged.pdf Ready · 0 Uploads ✓' : 'Merge 3 PDFs into 1 File', cx + 409, cy + 545);

  drawCursor(ctx, cx + 818 - 64, cy + 558, clamp01((p - 0.15) * 4));
}

function drawRealPrivacyStage(ctx: CanvasRenderingContext2D, p: number, timeSec: number) {
  drawShortsBackdrop(ctx, timeSec, 'emerald');
  drawTopBannerText(ctx, 'Proof It Is Offline', 'Zero Uploads Ever', '#4ADE80', 1);

  const area = drawBrowserShell(ctx, 56, 330, 968, 1140, 0, 'droppress.vercel.app', true);
  const cx = area.contentX + area.contentW / 2;

  rr(ctx, cx - 340, area.contentY + 140, 680, 420, 34);
  ctx.fillStyle = 'rgba(10, 38, 28, 0.94)';
  ctx.fill();
  ctx.strokeStyle = '#4ADE80';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.font = `900 112px ${MONO_FONT}`;
  ctx.fillStyle = '#4ADE80';
  ctx.fillText('0 B', cx, area.contentY + 325);
  ctx.font = `800 34px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Uploaded to the Internet', cx, area.contentY + 395);
  ctx.font = `600 24px ${MONO_FONT}`;
  ctx.fillStyle = '#86EFAC';
  ctx.fillText('AIRPLANE MODE ACTIVE  ·  100% LOCAL', cx, area.contentY + 465);

  drawCursor(ctx, cx + 245, area.contentY + 516, clamp01((p - 0.2) * 3));
}

function drawCtaStage(ctx: CanvasRenderingContext2D, p: number, timeSec: number) {
  drawShortsBackdrop(ctx, timeSec, 'cyan');
  const pulse = (Math.sin(timeSec * 5) + 1) * 0.5;
  const pop = easeOutBack(clamp01(p * 3));

  ctx.save();
  ctx.translate(PROMO_WIDTH / 2, 520);
  ctx.scale(pop, pop);
  drawDropPressLogo(ctx, 0, 0, 260);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.font = `900 84px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('Try the Free Beta', PROMO_WIDTH / 2, 790);

  ctx.save();
  ctx.translate(PROMO_WIDTH / 2, 980);
  ctx.scale(pop * (1 + pulse * 0.025), pop * (1 + pulse * 0.025));
  rr(ctx, -430, -96, 860, 192, 34);
  const g = ctx.createLinearGradient(-430, 0, 430, 0);
  g.addColorStop(0, '#06B6D4');
  g.addColorStop(0.5, '#2563EB');
  g.addColorStop(1, '#4F46E5');
  ctx.fillStyle = g;
  ctx.shadowColor = 'rgba(56, 189, 248, 0.65)';
  ctx.shadowBlur = 46;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(224,242,254,0.85)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  ctx.font = `900 58px ${MONO_FONT}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText('droppress.vercel.app', 0, 20);
  ctx.restore();

  rr(ctx, PROMO_WIDTH / 2 - 365, 1185, 730, 86, 43);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
  ctx.fill();
  ctx.strokeStyle = '#4ADE80';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.font = `800 31px ${DISPLAY_FONT}`;
  ctx.fillStyle = '#86EFAC';
  ctx.fillText('100% Free & Offline · Zero Uploads', PROMO_WIDTH / 2, 1239);

  drawCursor(ctx, PROMO_WIDTH / 2 + 345, 1044, (p * 2.5) % 1);
}

function drawKaraokeCaptions(
  ctx: CanvasRenderingContext2D,
  exportSec: number,
  schedule: readonly ScheduledNarrationBeat[]
) {
  const active = resolveScheduledCaption(exportSec, schedule);
  if (!active) return;

  const { item, activeWordIndex } = active;
  const fadeIn = easeOutCubic(clamp01((exportSec - item.startSec + 0.08) / 0.2));
  const fadeOut = 1 - easeInCubic(clamp01((exportSec - (item.endSec - 0.1)) / 0.26));
  const alpha = clamp01(Math.min(fadeIn, fadeOut));
  if (alpha <= 0.02) return;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `800 34px ${DISPLAY_FONT}`;

  const lines = splitCaptionLines(item.words, 32).slice(0, 3);
  const lineH = 50;
  const padY = 26;
  const boxW = 948;
  const boxH = lines.length * lineH + padY * 2;
  const boxX = (PROMO_WIDTH - boxW) / 2;
  const boxY = 1810 - boxH;

  rr(ctx, boxX, boxY, boxW, boxH, 28);
  ctx.fillStyle = 'rgba(6, 10, 20, 0.9)';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
  ctx.stroke();

  let wordIdx = 0;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  lines.forEach((lw, li) => {
    const fullW = ctx.measureText(lw.join(' ')).width;
    let cx = PROMO_WIDTH / 2 - fullW / 2;
    const by = boxY + padY + lineH * (li + 0.5);
    lw.forEach((word, wi) => {
      const isCur = wordIdx === activeWordIndex;
      const isDone = wordIdx < activeWordIndex;
      const chunk = wi === lw.length - 1 ? word : `${word} `;
      const chunkW = ctx.measureText(chunk).width;
      if (isCur) {
        const wOnly = ctx.measureText(word).width;
        rr(ctx, cx - 7, by - 22, wOnly + 14, 44, 10);
        ctx.fillStyle = 'rgba(6, 182, 212, 0.34)';
        ctx.fill();
        ctx.fillStyle = '#67E8F9';
      } else if (isDone) {
        ctx.fillStyle = '#FFFFFF';
      } else {
        ctx.fillStyle = 'rgba(203,213,225,0.68)';
      }
      ctx.fillText(word, cx, by);
      cx += chunkW;
      wordIdx += 1;
    });
  });

  ctx.restore();
}

export function renderBrowserShowcaseFrame(
  ctx: CanvasRenderingContext2D,
  exportSec: number,
  totalSec: number,
  schedule: readonly ScheduledNarrationBeat[],
  options?: { showCaptions?: boolean }
): void {
  const { stage, stageLocalProgress } = resolveShortsStage(exportSec, totalSec, schedule);
  ctx.save();
  ctx.clearRect(0, 0, PROMO_WIDTH, PROMO_HEIGHT);

  switch (stage) {
    case 'hook-ads':
      drawHookAdsStage(ctx, stageLocalProgress, exportSec);
      break;
    case 'real-home':
      drawRealHomeStage(ctx, stageLocalProgress, exportSec);
      break;
    case 'real-video':
      drawRealVideoStage(ctx, stageLocalProgress, exportSec);
      break;
    case 'real-bg':
      drawRealBgStage(ctx, stageLocalProgress, exportSec);
      break;
    case 'real-3d':
      drawReal3dStage(ctx, stageLocalProgress, exportSec);
      break;
    case 'real-pdf':
      drawRealPdfStage(ctx, stageLocalProgress, exportSec);
      break;
    case 'real-privacy':
      drawRealPrivacyStage(ctx, stageLocalProgress, exportSec);
      break;
    case 'cta':
      drawCtaStage(ctx, stageLocalProgress, exportSec);
      break;
  }

  // Top sleek progress bar
  const padX = 56;
  const barW = PROMO_WIDTH - padX * 2;
  rr(ctx, padX, 66, barW, 8, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fill();
  rr(ctx, padX, 66, Math.max(8, barW * clamp01(exportSec / Math.max(1, totalSec))), 8, 4);
  ctx.fillStyle = '#38BDF8';
  ctx.fill();

  if (options?.showCaptions ?? true) {
    drawKaraokeCaptions(ctx, exportSec, schedule);
  }
  ctx.restore();
}
