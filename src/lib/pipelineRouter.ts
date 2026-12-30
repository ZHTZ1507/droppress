import type { ToolModule } from './smartRouter';

export type PipelineSourceKind = 'image' | 'video' | 'pdf' | 'audio' | 'text' | 'code' | 'model3d' | 'other';

export interface PipelineTarget {
  tool: ToolModule;
  action: 'route' | 'ocr-text';
}

export function classifyPipelineSource(file: { name: string; mimeType?: string }): PipelineSourceKind {
  const mime = (file.mimeType || '').toLowerCase();
  const ext = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';

  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'ico', 'svg'].includes(ext)) {
    return 'image';
  }
  if (mime.startsWith('video/') || ['mp4', 'mov', 'webm', 'mkv', 'm4v'].includes(ext)) {
    return 'video';
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return 'pdf';
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'ogg', 'aac'].includes(ext)) {
    return 'audio';
  }
  if (mime.startsWith('model/') || ['glb', 'gltf', 'obj', 'stl'].includes(ext)) {
    return 'model3d';
  }
  if (mime === 'application/json' || ['json', 'csv', 'html', 'css', 'js', 'ts', 'sql', 'xml'].includes(ext)) {
    return 'code';
  }
  if (mime.startsWith('text/') || ['txt', 'md', 'markdown', 'log'].includes(ext)) {
    return 'text';
  }
  return 'other';
}

export function getPipelineTargets(
  file: { name: string; mimeType?: string },
  excludeTool?: ToolModule
): PipelineTarget[] {
  const kind = classifyPipelineSource(file);
  let candidates: PipelineTarget[] = [];

  if (kind === 'image') {
    candidates = [
      { tool: 'photo', action: 'route' },
      { tool: 'media', action: 'route' },
      { tool: 'design', action: 'route' },
      { tool: 'studio3d', action: 'route' },
      { tool: 'pdf', action: 'route' },
      { tool: 'text', action: 'ocr-text' },
    ];
  } else if (kind === 'video') {
    candidates = [
      { tool: 'video', action: 'route' },
      { tool: 'media', action: 'route' },
    ];
  } else if (kind === 'pdf') {
    candidates = [
      { tool: 'pdf', action: 'route' },
      { tool: 'media', action: 'route' },
    ];
  } else if (kind === 'audio') {
    candidates = [
      { tool: 'audio', action: 'route' },
      { tool: 'text', action: 'route' },
    ];
  } else if (kind === 'code') {
    candidates = [
      { tool: 'code', action: 'route' },
      { tool: 'text', action: 'route' },
    ];
  } else if (kind === 'text') {
    candidates = [
      { tool: 'text', action: 'route' },
      { tool: 'code', action: 'route' },
    ];
  } else if (kind === 'model3d') {
    candidates = [{ tool: 'studio3d', action: 'route' }];
  }

  return candidates.filter((c) => c.tool !== excludeTool);
}
