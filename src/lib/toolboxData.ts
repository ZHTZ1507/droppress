import type { FileKind } from './types';

export type ToolboxCategoryId =
  | 'files'
  | 'design'
  | 'docs'
  | 'ai'
  | 'ops'
  | 'directories';

export type ToolboxFilter = 'all' | ToolboxCategoryId;

export interface ToolboxItem {
  id: string;
  name: string;
  url: string;
  category: ToolboxCategoryId;
  description: string;
  tags: string[];
  accent: string;
  isCustom?: boolean;
}

export interface WorkspaceStack {
  id: string;
  name: string;
  toolIds: string[];
  isBuiltIn?: boolean;
}

export interface ToolboxStorageState {
  pinnedIds: string[];
  customTools: ToolboxItem[];
  stacks: WorkspaceStack[];
}

export const FREE_PIN_LIMIT = 5;
export const TOOLBOX_STORAGE_KEY = 'droppress.toolbox.v1';

export const BUILTIN_TOOLS: ToolboxItem[] = [
  // 1. Files, Conversion & Browser Utilities
  {
    id: 'onlinetools',
    name: 'Online Tools (Browserling)',
    url: 'https://onlinetools.com',
    category: 'files',
    description:
      'Quick client-side converters and format helpers for images, text, encodings, CSV/JSON, and math without installing software.',
    tags: ['converter', 'csv', 'json', 'text', 'encoding'],
    accent: '#3B82F6',
  },
  {
    id: 'wetransfer',
    name: 'WeTransfer',
    url: 'https://wetransfer.com',
    category: 'files',
    description: 'Straightforward file transfers and sharing links.',
    tags: ['transfer', 'share', 'upload', 'delivery'],
    accent: '#2563EB',
  },
  {
    id: 'dropbox',
    name: 'Dropbox',
    url: 'https://www.dropbox.com',
    category: 'files',
    description: 'Cloud storage, syncing, and basic file recovery.',
    tags: ['cloud', 'sync', 'storage', 'backup'],
    accent: '#0061FF',
  },
  {
    id: 'gdrive',
    name: 'Google Drive',
    url: 'https://drive.google.com',
    category: 'files',
    description: 'Cloud file storage, syncing, and instant sharing.',
    tags: ['cloud', 'google', 'storage', 'share'],
    accent: '#10B981',
  },

  // 2. Design, Media & Video
  {
    id: 'canva',
    name: 'Canva',
    url: 'https://www.canva.com',
    category: 'design',
    description: 'Fast templates for social graphics, thumbnails, and decks.',
    tags: ['design', 'templates', 'thumbnails', 'slides'],
    accent: '#06B6D4',
  },
  {
    id: 'penpot',
    name: 'Penpot',
    url: 'https://penpot.app',
    category: 'design',
    description: 'Open-source, browser-based design and prototyping.',
    tags: ['open-source', 'ui', 'figma', 'prototype'],
    accent: '#14B8A6',
  },
  {
    id: 'capcut',
    name: 'CapCut',
    url: 'https://www.capcut.com',
    category: 'design',
    description: 'Quick browser/desktop video editing for short-form clips.',
    tags: ['video', 'editor', 'reels', 'tiktok', 'shorts'],
    accent: '#E2E8F0',
  },
  {
    id: 'removebg',
    name: 'Remove.bg',
    url: 'https://www.remove.bg',
    category: 'design',
    description: 'Fast background removal for still images.',
    tags: ['background', 'cutout', 'png', 'image'],
    accent: '#6366F1',
  },
  {
    id: 'unscreen',
    name: 'Unscreen',
    url: 'https://www.unscreen.com',
    category: 'design',
    description: 'Automatic background removal for video clips and GIFs.',
    tags: ['video', 'gif', 'background', 'cutout'],
    accent: '#8B5CF6',
  },

  // 3. Notes, Docs & Project Tracking
  {
    id: 'notion',
    name: 'Notion',
    url: 'https://www.notion.so',
    category: 'docs',
    description: 'All-in-one docs, wikis, and task databases.',
    tags: ['notes', 'wiki', 'tasks', 'docs'],
    accent: '#CBD5E1',
  },
  {
    id: 'trello',
    name: 'Trello',
    url: 'https://trello.com',
    category: 'docs',
    description: 'Visual Kanban boards for project tracking.',
    tags: ['kanban', 'boards', 'projects', 'tasks'],
    accent: '#0EA5E9',
  },
  {
    id: 'airtable',
    name: 'Airtable',
    url: 'https://airtable.com',
    category: 'docs',
    description: 'Spreadsheet-style relational databases.',
    tags: ['database', 'spreadsheet', 'crm', 'tracking'],
    accent: '#F59E0B',
  },
  {
    id: 'gdocs',
    name: 'Google Docs, Sheets & Forms',
    url: 'https://docs.google.com',
    category: 'docs',
    description: 'Zero-install collaboration, spreadsheets, and surveys.',
    tags: ['docs', 'sheets', 'forms', 'google'],
    accent: '#3B82F6',
  },

  // 4. AI, Writing & Research
  {
    id: 'aistudio',
    name: 'Google AI Studio',
    url: 'https://aistudio.google.com',
    category: 'ai',
    description: 'Prototyping prompts and experimenting with models in the browser.',
    tags: ['ai', 'prompts', 'models', 'prototyping'],
    accent: '#60A5FA',
  },
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    url: 'https://chatgpt.com',
    category: 'ai',
    description: 'General drafting, Q&A, and translation.',
    tags: ['ai', 'writing', 'translation', 'research'],
    accent: '#10B981',
  },
  {
    id: 'grammarly',
    name: 'Grammarly',
    url: 'https://www.grammarly.com',
    category: 'ai',
    description: 'Real-time grammar and tone checks.',
    tags: ['writing', 'grammar', 'tone', 'editing'],
    accent: '#22C55E',
  },

  // 5. Automation, Forms & Web Ops
  {
    id: 'n8n',
    name: 'n8n',
    url: 'https://n8n.io',
    category: 'ops',
    description: 'Open-source workflow automation connecting apps and APIs.',
    tags: ['automation', 'open-source', 'api', 'workflows'],
    accent: '#F97316',
  },
  {
    id: 'zapier',
    name: 'Zapier',
    url: 'https://zapier.com',
    category: 'ops',
    description: 'No-code automation for repetitive app workflows.',
    tags: ['automation', 'no-code', 'integrations'],
    accent: '#FB923C',
  },
  {
    id: 'tally',
    name: 'Tally',
    url: 'https://tally.so',
    category: 'ops',
    description: 'Clean, fast online forms and surveys.',
    tags: ['forms', 'surveys', 'no-code', 'feedback'],
    accent: '#A78BFA',
  },
  {
    id: 'typeform',
    name: 'Typeform',
    url: 'https://www.typeform.com',
    category: 'ops',
    description: 'Interactive conversational forms and surveys.',
    tags: ['forms', 'surveys', 'quizzes', 'ux'],
    accent: '#EC4899',
  },
  {
    id: 'cal',
    name: 'Cal.com',
    url: 'https://cal.com',
    category: 'ops',
    description: 'Open-source scheduling links without back-and-forth emails.',
    tags: ['calendar', 'booking', 'open-source', 'scheduling'],
    accent: '#94A3B8',
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    url: 'https://www.cloudflare.com',
    category: 'ops',
    description: 'DNS, caching, and edge security.',
    tags: ['dns', 'cdn', 'security', 'edge', 'ops'],
    accent: '#F59E0B',
  },
  {
    id: 'clarity',
    name: 'Microsoft Clarity',
    url: 'https://clarity.microsoft.com',
    category: 'ops',
    description: 'Free heatmaps and session recordings.',
    tags: ['heatmaps', 'analytics', 'ux', 'free'],
    accent: '#38BDF8',
  },
  {
    id: 'posthog',
    name: 'PostHog',
    url: 'https://posthog.com',
    category: 'ops',
    description: 'Open-source product analytics, session replay, and feature flags.',
    tags: ['analytics', 'open-source', 'replay', 'flags'],
    accent: '#F43F5E',
  },

  // 6. Directories to Keep Bookmarked
  {
    id: 'startupstash',
    name: 'Startup Stash',
    url: 'https://startupstash.com',
    category: 'directories',
    description: 'Curated directory of startup, dev, and marketing tools.',
    tags: ['directory', 'startups', 'marketing', 'bookmarks'],
    accent: '#6366F1',
  },
  {
    id: 'webdesigntoolbox',
    name: 'Webdesign Toolbox',
    url: 'https://webdesigntoolbox.com',
    category: 'directories',
    description: 'Large categorized index of web design and dev utilities.',
    tags: ['directory', 'web-design', 'dev', 'index'],
    accent: '#06B6D4',
  },
];

export const DEFAULT_STACKS: WorkspaceStack[] = [
  {
    id: 'stack-creator',
    name: 'Creator Stack',
    toolIds: ['capcut', 'canva', 'wetransfer'],
    isBuiltIn: true,
  },
  {
    id: 'stack-launch',
    name: 'Launch Ops Stack',
    toolIds: ['cloudflare', 'posthog', 'tally', 'cal'],
    isBuiltIn: true,
  },
];

export const DEFAULT_PINNED_IDS = ['canva', 'wetransfer', 'notion', 'capcut', 'chatgpt'];

export const TOOLBOX_CATEGORIES: ToolboxCategoryId[] = [
  'files',
  'design',
  'docs',
  'ai',
  'ops',
  'directories',
];

export function sanitizeToolUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z]+:/i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function getFaviconUrl(url: string): string | null {
  const host = getHostname(url);
  if (!host || !host.includes('.')) return null;
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=64`;
}

export function filterToolboxItems(
  items: ToolboxItem[],
  category: ToolboxFilter,
  query: string
): ToolboxItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.tags.some((tag) => tag.toLowerCase().includes(q)) ||
      getHostname(item.url).toLowerCase().includes(q)
    );
  });
}

export interface NextStepSuggestion {
  toolId: string;
  name: string;
  url: string;
  labelKey: 'nextEditCapcut' | 'nextRemoveUnscreen' | 'nextSendWeTransfer' | 'nextDesignCanva' | 'nextCleanRemoveBg' | 'nextSaveDrive' | 'nextOrganizeNotion' | 'nextStoreDropbox';
}

export function getNextStepSuggestions(kind: FileKind): NextStepSuggestion[] {
  if (kind === 'video' || kind === 'gif') {
    return [
      { toolId: 'capcut', name: 'CapCut', url: 'https://www.capcut.com', labelKey: 'nextEditCapcut' },
      { toolId: 'unscreen', name: 'Unscreen', url: 'https://www.unscreen.com', labelKey: 'nextRemoveUnscreen' },
      { toolId: 'wetransfer', name: 'WeTransfer', url: 'https://wetransfer.com', labelKey: 'nextSendWeTransfer' },
    ];
  }
  if (kind === 'image') {
    return [
      { toolId: 'canva', name: 'Canva', url: 'https://www.canva.com', labelKey: 'nextDesignCanva' },
      { toolId: 'removebg', name: 'Remove.bg', url: 'https://www.remove.bg', labelKey: 'nextCleanRemoveBg' },
      { toolId: 'wetransfer', name: 'WeTransfer', url: 'https://wetransfer.com', labelKey: 'nextSendWeTransfer' },
    ];
  }
  if (kind === 'pdf') {
    return [
      { toolId: 'notion', name: 'Notion', url: 'https://www.notion.so', labelKey: 'nextOrganizeNotion' },
      { toolId: 'dropbox', name: 'Dropbox', url: 'https://www.dropbox.com', labelKey: 'nextStoreDropbox' },
      { toolId: 'gdrive', name: 'Google Drive', url: 'https://drive.google.com', labelKey: 'nextSaveDrive' },
    ];
  }
  return [];
}

export function loadToolboxState(storage?: Storage): ToolboxStorageState {
  const fallback: ToolboxStorageState = {
    pinnedIds: DEFAULT_PINNED_IDS,
    customTools: [],
    stacks: DEFAULT_STACKS,
  };
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  try {
    const raw = store?.getItem(TOOLBOX_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ToolboxStorageState>;
    return {
      pinnedIds: Array.isArray(parsed.pinnedIds)
        ? parsed.pinnedIds.filter((id): id is string => typeof id === 'string')
        : DEFAULT_PINNED_IDS,
      customTools: Array.isArray(parsed.customTools)
        ? parsed.customTools.filter(
            (t): t is ToolboxItem =>
              Boolean(t) &&
              typeof t.id === 'string' &&
              typeof t.name === 'string' &&
              Boolean(sanitizeToolUrl(t.url))
          )
        : [],
      stacks: Array.isArray(parsed.stacks)
        ? parsed.stacks.filter(
            (s): s is WorkspaceStack =>
              Boolean(s) &&
              typeof s.id === 'string' &&
              typeof s.name === 'string' &&
              Array.isArray(s.toolIds)
          )
        : DEFAULT_STACKS,
    };
  } catch {
    return fallback;
  }
}

export function saveToolboxState(state: ToolboxStorageState, storage?: Storage): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  try {
    store?.setItem(TOOLBOX_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

export function validateImportedToolbox(rawJson: string): ToolboxStorageState {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid toolbox JSON file.');
  }
  const validCategories = new Set<string>(TOOLBOX_CATEGORIES);

  const customTools: ToolboxItem[] = [];
  if (Array.isArray(parsed.customTools)) {
    for (const entry of parsed.customTools) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      const safeUrl = typeof e.url === 'string' ? sanitizeToolUrl(e.url) : null;
      if (!safeUrl || typeof e.name !== 'string' || !e.name.trim()) continue;
      customTools.push({
        id:
          typeof e.id === 'string' && e.id.trim()
            ? e.id.trim()
            : `custom-${Date.now().toString(36)}-${customTools.length}`,
        name: e.name.trim().slice(0, 60),
        url: safeUrl,
        category:
          typeof e.category === 'string' && validCategories.has(e.category)
            ? (e.category as ToolboxCategoryId)
            : 'files',
        description:
          typeof e.description === 'string' ? e.description.trim().slice(0, 180) : '',
        tags: Array.isArray(e.tags)
          ? e.tags.filter((t): t is string => typeof t === 'string').slice(0, 6)
          : [],
        accent: typeof e.accent === 'string' ? e.accent : '#3B82F6',
        isCustom: true,
      });
    }
  }

  const stacks: WorkspaceStack[] = [];
  if (Array.isArray(parsed.stacks)) {
    for (const entry of parsed.stacks) {
      if (!entry || typeof entry !== 'object') continue;
      const e = entry as Record<string, unknown>;
      if (typeof e.name !== 'string' || !e.name.trim() || !Array.isArray(e.toolIds)) continue;
      const ids = e.toolIds.filter((id): id is string => typeof id === 'string');
      if (ids.length === 0) continue;
      stacks.push({
        id:
          typeof e.id === 'string' && e.id.trim()
            ? e.id.trim()
            : `stack-${Date.now().toString(36)}-${stacks.length}`,
        name: e.name.trim().slice(0, 50),
        toolIds: ids,
        isBuiltIn: Boolean(e.isBuiltIn),
      });
    }
  }

  const pinnedIds = Array.isArray(parsed.pinnedIds)
    ? parsed.pinnedIds.filter((id): id is string => typeof id === 'string')
    : [];

  return {
    pinnedIds,
    customTools,
    stacks: stacks.length > 0 ? stacks : DEFAULT_STACKS,
  };
}
