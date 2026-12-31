import { DROPPRESS_SHARE_URL } from './appLinks';
import type { ToolModule } from './smartRouter';

export interface DeepLinkTarget {
  tool: ToolModule;
  slug: string;
  title: string;
  inspectorTab?: 'image' | 'pdf' | 'video';
}

export const DEFAULT_PAGE_TITLE =
  'DropPress — Offline Video Compressor, AI Background Remover & Free PDF Editor';

const CANONICAL_TOOL_ENTRIES: Record<ToolModule, DeepLinkTarget> = {
  media: {
    tool: 'media',
    slug: 'bg-remove',
    title: 'AI Background Remover & Media Studio — DropPress',
    inspectorTab: 'image',
  },
  video: {
    tool: 'video',
    slug: 'video-shrink',
    title: 'Video Compressor (Discord 10MB & 25MB) — DropPress',
  },
  pdf: {
    tool: 'pdf',
    slug: 'pdf-tools',
    title: 'Free Offline PDF Editor & Merger — DropPress',
  },
  studio3d: {
    tool: 'studio3d',
    slug: '3d-studio',
    title: '3D Studio (Image & Text to 3D) — DropPress',
  },
  'ai-studio': {
    tool: 'ai-studio',
    slug: 'ai-hub',
    title: 'Offline AI Studio (Chat, TTS & Whisper) — DropPress',
  },
  photo: {
    tool: 'photo',
    slug: 'photo',
    title: 'Photo & Bundle Studio — DropPress',
  },
  design: {
    tool: 'design',
    slug: 'design',
    title: 'Design Studio — DropPress',
  },
  audio: {
    tool: 'audio',
    slug: 'audio',
    title: 'Audio Studio & Transcription — DropPress',
  },
  text: {
    tool: 'text',
    slug: 'text',
    title: 'Text Enhancer & Cleaner — DropPress',
  },
  workspace: {
    tool: 'workspace',
    slug: 'workspace',
    title: 'Workspace, Notes & Kanban — DropPress',
  },
  math: {
    tool: 'math',
    slug: 'math',
    title: 'Math & Data Lab — DropPress',
  },
  forms: {
    tool: 'forms',
    slug: 'forms',
    title: 'Form Builder — DropPress',
  },
  code: {
    tool: 'code',
    slug: 'code',
    title: 'Code & JSON Studio — DropPress',
  },
  utils: {
    tool: 'utils',
    slug: 'utils',
    title: 'Quick Daily Utilities — DropPress',
  },
  'all-tools': {
    tool: 'all-tools',
    slug: 'all-tools',
    title: 'All Offline Tools — DropPress',
  },
};

const SLUG_ALIAS_MAP: Record<string, ToolModule> = {
  'bg-remove': 'media',
  'background-remover': 'media',
  media: 'media',
  'video-shrink': 'video',
  video: 'video',
  'pdf-tools': 'pdf',
  pdf: 'pdf',
  '3d-studio': 'studio3d',
  studio3d: 'studio3d',
  'ai-hub': 'ai-studio',
  'ai-studio': 'ai-studio',
  photo: 'photo',
  design: 'design',
  audio: 'audio',
  text: 'text',
  workspace: 'workspace',
  math: 'math',
  forms: 'forms',
  code: 'code',
  utils: 'utils',
  'all-tools': 'all-tools',
};

export const SITEMAP_TOOL_SLUGS: string[] = [
  'bg-remove',
  'video-shrink',
  'pdf-tools',
  '3d-studio',
  'ai-hub',
  'photo',
  'design',
  'audio',
  'text',
  'code',
  'workspace',
  'math',
  'forms',
  'utils',
  'all-tools',
];

export function parseToolDeepLink(search: string): DeepLinkTarget | null {
  try {
    const params = new URLSearchParams(search || '');
    const raw = (params.get('tool') || '').trim().toLowerCase();
    if (!raw) return null;
    const mappedTool = SLUG_ALIAS_MAP[raw];
    if (!mappedTool) return null;
    return CANONICAL_TOOL_ENTRIES[mappedTool];
  } catch {
    return null;
  }
}

export function getCanonicalToolSlug(tool: ToolModule): string {
  return CANONICAL_TOOL_ENTRIES[tool]?.slug ?? 'bg-remove';
}

export function getToolPageTitle(tool: ToolModule, hasExplicitTool = true): string {
  if (tool === 'media' && !hasExplicitTool) {
    return DEFAULT_PAGE_TITLE;
  }
  return CANONICAL_TOOL_ENTRIES[tool]?.title ?? DEFAULT_PAGE_TITLE;
}

export function buildToolShareUrl(tool?: ToolModule | string, baseUrl?: string): string {
  const origin =
    baseUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : `${DROPPRESS_SHARE_URL}/`);

  const normalizedBase = origin.endsWith('/') ? origin : `${origin}`;
  if (!tool) {
    if (typeof window !== 'undefined') {
      return window.location.href;
    }
    return DROPPRESS_SHARE_URL;
  }
  const slug =
    tool in CANONICAL_TOOL_ENTRIES
      ? getCanonicalToolSlug(tool as ToolModule)
      : String(tool).trim().toLowerCase();
  return `${normalizedBase}?tool=${encodeURIComponent(slug)}`;
}

export function getAllDeepLinkEntries(): DeepLinkTarget[] {
  return Object.values(CANONICAL_TOOL_ENTRIES);
}
