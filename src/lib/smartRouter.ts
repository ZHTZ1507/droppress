export type ToolModule =
  | 'media'
  | 'photo'
  | 'video'
  | 'design'
  | 'workspace'
  | 'audio'
  | 'text'
  | 'math'
  | 'forms'
  | 'pdf'
  | 'code'
  | 'utils'
  | 'studio3d'
  | 'ai-studio'
  | 'all-tools';

export type RoutedFileCategory =
  | 'image'
  | 'gif'
  | 'video'
  | 'pdf'
  | 'audio'
  | 'code'
  | 'text'
  | 'model3d'
  | 'unsupported';

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'avif', 'ico', 'bmp', 'heic']);
const VIDEO_EXTS = new Set(['mp4', 'mov', 'webm', 'mkv', 'm4v', 'avi']);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'm4a', 'ogg', 'aac', 'flac', 'opus']);
const MODEL3D_EXTS = new Set(['glb', 'gltf', 'obj', 'stl']);
const CODE_EXTS = new Set([
  'json',
  'csv',
  'js',
  'mjs',
  'ts',
  'tsx',
  'jsx',
  'py',
  'html',
  'htm',
  'css',
  'xml',
  'sql',
  'yaml',
  'yml',
]);
const TEXT_EXTS = new Set(['txt', 'md', 'markdown', 'log', 'rtf']);

function getExt(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx + 1).toLowerCase() : '';
}

export function classifyFileDestination(file: {
  name: string;
  type?: string;
}): RoutedFileCategory {
  const mime = (file.type || '').toLowerCase();
  const ext = getExt(file.name);

  if (mime === 'image/gif' || ext === 'gif') return 'gif';
  if (mime.startsWith('model/') || MODEL3D_EXTS.has(ext)) return 'model3d';
  if (mime.startsWith('image/') || IMAGE_EXTS.has(ext)) return 'image';
  if (mime.startsWith('video/') || VIDEO_EXTS.has(ext)) return 'video';
  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime.startsWith('audio/') || AUDIO_EXTS.has(ext)) return 'audio';
  if (
    mime === 'application/json' ||
    mime === 'text/csv' ||
    mime === 'text/html' ||
    mime === 'text/css' ||
    mime.includes('javascript') ||
    mime.includes('xml') ||
    CODE_EXTS.has(ext)
  ) {
    return 'code';
  }
  if (mime === 'text/plain' || mime === 'text/markdown' || TEXT_EXTS.has(ext)) {
    return 'text';
  }
  return 'unsupported';
}

export interface RouteDecision {
  targetTool: ToolModule;
  inspectorTab?: 'image' | 'pdf' | 'video';
  pdfSubMode?: 'editor' | 'merge';
  kindSummary: RoutedFileCategory | 'mixed';
}

/**
 * Routes 1 or more dropped/pasted files straight to the best matching tool.
 */
export function routeDroppedFiles(
  files: readonly { name: string; type?: string }[]
): RouteDecision {
  if (files.length === 0) {
    return { targetTool: 'media', kindSummary: 'unsupported' };
  }

  const kinds = files.map((f) => classifyFileDestination(f));

  if (files.length === 1) {
    const k = kinds[0];
    if (k === 'model3d') {
      return { targetTool: 'studio3d', kindSummary: 'model3d' };
    }
    if (k === 'video') {
      return { targetTool: 'video', kindSummary: 'video' };
    }
    if (k === 'pdf') {
      return { targetTool: 'pdf', pdfSubMode: 'editor', kindSummary: 'pdf' };
    }
    if (k === 'audio') {
      return { targetTool: 'audio', kindSummary: 'audio' };
    }
    if (k === 'code') {
      return { targetTool: 'code', kindSummary: 'code' };
    }
    if (k === 'text') {
      return { targetTool: 'text', kindSummary: 'text' };
    }
    if (k === 'image' || k === 'gif') {
      return { targetTool: 'media', inspectorTab: 'image', kindSummary: k };
    }
    return { targetTool: 'media', kindSummary: 'unsupported' };
  }

  // Multi-file batches
  if (kinds.every((k) => k === 'pdf')) {
    return { targetTool: 'pdf', pdfSubMode: 'merge', kindSummary: 'pdf' };
  }
  if (kinds.every((k) => k === 'image' || k === 'gif')) {
    return { targetTool: 'media', inspectorTab: 'image', kindSummary: 'image' };
  }
  if (kinds.every((k) => k === 'video')) {
    return { targetTool: 'media', inspectorTab: 'video', kindSummary: 'video' };
  }
  if (kinds.some((k) => k === 'image' || k === 'gif')) {
    return { targetTool: 'media', inspectorTab: 'image', kindSummary: 'mixed' };
  }
  if (kinds.some((k) => k === 'pdf')) {
    return { targetTool: 'media', inspectorTab: 'pdf', kindSummary: 'mixed' };
  }
  if (kinds.some((k) => k === 'video')) {
    return { targetTool: 'media', inspectorTab: 'video', kindSummary: 'mixed' };
  }
  if (kinds[0] === 'audio') return { targetTool: 'audio', kindSummary: 'mixed' };
  if (kinds[0] === 'code') return { targetTool: 'code', kindSummary: 'mixed' };
  if (kinds[0] === 'text') return { targetTool: 'text', kindSummary: 'mixed' };

  return { targetTool: 'media', kindSummary: 'unsupported' };
}

export interface SavedBannerInfo {
  beforeLabel: string;
  afterLabel: string;
  pctSmaller: number;
  text: string;
}

export function formatSavedBanner(
  beforeBytes: number,
  afterBytes: number,
  template: string,
  formatSize: (bytes: number) => string
): SavedBannerInfo {
  const safeBefore = Math.max(0, beforeBytes);
  const safeAfter = Math.max(0, afterBytes);
  const pctSmaller =
    safeBefore > 0
      ? Math.max(0, Math.round(((safeBefore - safeAfter) / safeBefore) * 100))
      : 0;
  const beforeLabel = formatSize(safeBefore);
  const afterLabel = formatSize(safeAfter);
  const text = template
    .replace(/\{before\}/g, beforeLabel)
    .replace(/\{after\}/g, afterLabel)
    .replace(/\{pct\}/g, String(pctSmaller));

  return { beforeLabel, afterLabel, pctSmaller, text };
}
