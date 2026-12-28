export interface BitratePlanInput {
  targetSizeMb: number;
  durationSeconds: number;
  sourceWidth?: number;
  sourceHeight?: number;
  sourceSizeBytes?: number;
  audioKbps?: number;
  muteAudio?: boolean;
  maxHeight?: 0 | 1080 | 720 | 480;
  fps?: 0 | 30 | 24;
}

export interface BitratePlan {
  targetBytes: number;
  usableBytes: number;
  totalKbps: number;
  audioKbps: number;
  videoKbps: number;
  outputWidth: number;
  outputHeight: number;
  recommendedFps: number;
  alreadyFits: boolean;
  qualityWarning: string | null;
  pass1Label: string;
  pass2Label: string;
}

const CONTAINER_OVERHEAD_FACTOR = 0.92; // Reserves 8% headroom for container muxing + VBR spikes

export function calculateTwoPassBitrate(input: BitratePlanInput): BitratePlan {
  const safeTargetMb = Math.max(0.5, Number.isFinite(input.targetSizeMb) ? input.targetSizeMb : 10);
  const safeDuration = Math.max(0.5, Number.isFinite(input.durationSeconds) ? input.durationSeconds : 1);
  const targetBytes = Math.round(safeTargetMb * 1024 * 1024);
  const usableBytes = Math.round(targetBytes * CONTAINER_OVERHEAD_FACTOR);

  const totalKbps = Math.round((usableBytes * 8) / (safeDuration * 1000));

  let audioKbps = 0;
  if (!input.muteAudio) {
    const requestedAudio = input.audioKbps ?? 96;
    // Never let audio consume more than 30% of the budget on tight clips
    audioKbps = Math.min(requestedAudio, Math.max(32, Math.round(totalKbps * 0.28)));
    if (totalKbps < 180) {
      audioKbps = Math.min(audioKbps, 32);
    }
  }

  const rawVideoKbps = totalKbps - audioKbps;
  const videoKbps = Math.max(80, Math.min(25000, rawVideoKbps));

  const srcW = Math.max(16, input.sourceWidth || 1280);
  const srcH = Math.max(16, input.sourceHeight || 720);

  // Recommend intelligent downscale if video bitrate is tight for source resolution
  let desiredMaxH = input.maxHeight && input.maxHeight > 0 ? input.maxHeight : srcH;
  if (!input.maxHeight) {
    if (videoKbps < 450 && srcH > 480) desiredMaxH = 480;
    else if (videoKbps < 1100 && srcH > 720) desiredMaxH = 720;
    else if (videoKbps < 2600 && srcH > 1080) desiredMaxH = 1080;
  }

  const scale = desiredMaxH < srcH ? desiredMaxH / srcH : 1;
  // Encoders require even pixel dimensions
  const outputWidth = Math.max(16, Math.floor((srcW * scale) / 2) * 2);
  const outputHeight = Math.max(16, Math.floor((srcH * scale) / 2) * 2);

  const recommendedFps =
    input.fps && input.fps > 0 ? input.fps : videoKbps < 500 ? 24 : 30;

  const alreadyFits =
    typeof input.sourceSizeBytes === 'number' &&
    input.sourceSizeBytes > 0 &&
    input.sourceSizeBytes <= targetBytes;

  let qualityWarning: string | null = null;
  if (rawVideoKbps < 120) {
    qualityWarning =
      'Very tight target for this duration. Consider muting audio, lowering resolution, or raising the target size.';
  } else if (rawVideoKbps < 300) {
    qualityWarning =
      'Heavy compression required. Output resolution is reduced to keep motion readable.';
  }

  return {
    targetBytes,
    usableBytes,
    totalKbps,
    audioKbps,
    videoKbps,
    outputWidth,
    outputHeight,
    recommendedFps,
    alreadyFits,
    qualityWarning,
    pass1Label: `Pass 1 budget: ${totalKbps.toLocaleString()} kbps total (${audioKbps} kbps audio)`,
    pass2Label: `Pass 2 encode: ${videoKbps.toLocaleString()} kbps video · ${outputWidth}×${outputHeight} @ ${recommendedFps} fps`,
  };
}
