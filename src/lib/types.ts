export type FileKind = 'image' | 'pdf' | 'video' | 'gif' | 'unsupported';

export type ImageOutputFormat = 'image/webp' | 'image/jpeg' | 'image/png' | 'image/avif' | 'image/x-icon';

export type MaxDimensionOption = 0 | 2560 | 1920 | 1280 | 800;

export type PdfMode = 'optimize' | 'merge' | 'split-range' | 'burst-zip';

export type ItemStatus = 'ready' | 'processing' | 'done' | 'error';

export interface MetadataReport {
  hasMetadata: boolean;
  segments: string[];
  estimatedBytes: number;
}

export interface MediaInfo {
  width?: number;
  height?: number;
  duration?: number;
  pageCount?: number;
  metadata?: MetadataReport;
}

export interface ProcessedOutput {
  blob: Blob;
  url: string;
  filename: string;
  mimeType: string;
  size: number;
  width?: number;
  height?: number;
  note?: string;
  usedFallbackFormat?: string;
  strippedMetadata?: boolean;
  durationMs: number;
}

export interface DropItem {
  id: string;
  file: File;
  kind: FileKind;
  previewUrl: string;
  status: ItemStatus;
  progress: number;
  mediaInfo: MediaInfo;
  output?: ProcessedOutput;
  error?: string;
}

export type WatermarkCornerPos = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';

export interface ImageSettings {
  format: ImageOutputFormat;
  quality: number; // 10 - 100
  maxDimension: MaxDimensionOption;
  stripMetadata: boolean;
  targetSizeMb: number | null;
  upscaleFactor?: 1 | 2 | 4;
  watermarkText?: string;
  watermarkOpacity?: number;
  watermarkCorner?: WatermarkCornerPos;
  autoRenamePattern?: string;
}

export interface PdfSettings {
  mode: PdfMode;
  splitRange: string;
  stripMetadata: boolean;
}

export interface VideoSettings {
  targetSizeMb: number;
  audioKbps: number;
  maxHeight: 0 | 1080 | 720 | 480;
  fps: 0 | 30 | 24;
  muteAudio: boolean;
  preferHardwareAccel?: boolean;
  trimStart?: number;
  trimEnd?: number;
  captionText?: string;
  captionPosition?: 'bottom' | 'top';
  brightness?: number; // 100 = default
  contrast?: number; // 100 = default
  saturation?: number; // 100 = default
  grayscale?: number; // 0 = default
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  category: 'all' | 'image' | 'video';
  isProOnly?: boolean;
  isCustom?: boolean;
  image?: Partial<ImageSettings>;
  video?: Partial<VideoSettings>;
}

export interface LicensePayload {
  v: number;
  tier: 'pro';
  email: string;
  orderId: string;
  iat: number;
}

export interface LicenseActivationMeta {
  provider: 'ecdsa' | 'lemonsqueezy';
  instanceId?: string;
  instanceName?: string;
  activationLimit?: number;
  activationUsage?: number;
  variantName?: string;
}

export interface VerifiedLicense {
  key: string;
  payload: LicensePayload;
  verifiedAt: number;
  activation?: LicenseActivationMeta;
}
