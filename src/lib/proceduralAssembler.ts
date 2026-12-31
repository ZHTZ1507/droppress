/**
 * Pure, dependency-free prompt parser for the zero-key Procedural 3D Object Assembler.
 * Recognizes 10 detailed hero object categories + color & finish modifiers across
 * English and common multilingual keywords.
 */

export type ProceduralObjectKind =
  | 'jet'
  | 'drone'
  | 'helmet'
  | 'sword'
  | 'car'
  | 'robot'
  | 'house'
  | 'tree'
  | 'planet'
  | 'crystal'
  | 'headphones'
  | 'trophy'
  | 'sculpture';

export interface ProceduralPalette {
  primary: string;
  secondary: string;
  accent: string;
  dark: string;
  metalness: number;
  roughness: number;
  emissiveIntensity: number;
}

export interface ProceduralBlueprint {
  kind: ProceduralObjectKind;
  palette: ProceduralPalette;
  matchedKeyword: string;
  label: string;
}

const KEYWORD_RULES: { kind: ProceduralObjectKind; label: string; words: string[] }[] = [
  {
    kind: 'drone',
    label: 'Stealth Drone',
    words: ['drone', 'quadcopter', 'uav', 'copter', '无人机', 'ドローン', '드론'],
  },
  {
    kind: 'helmet',
    label: 'Sci-Fi Helmet',
    words: ['helmet', 'visor', 'mask', 'headgear', '头盔', 'ヘルメット', '헬멧', 'casque moto'],
  },
  {
    kind: 'jet',
    label: 'Spaceship',
    words: ['spaceship', 'starship', 'rocket', 'fighter', 'jet', 'plane', 'airplane', 'aircraft', 'shuttle', 'ufo', '飞船', '火箭', '飞机', '戦艦', 'ロケット', '우주선', 'fusée', 'raumschiff'],
  },
  {
    kind: 'sword',
    label: 'Sword',
    words: ['sword', 'katana', 'blade', 'dagger', 'saber', 'lightsaber', 'excalibur', 'claymore', '剑', '刀', '刀剣', '剣', '검', 'épée', 'schwert', 'espada'],
  },
  {
    kind: 'car',
    label: 'Sports Car',
    words: ['sports car', 'racecar', 'supercar', 'coupe', 'car', 'truck', 'vehicle', 'auto', '汽车', '跑车', '車', '自動車', '자동차', 'voiture', 'coche'],
  },
  {
    kind: 'robot',
    label: 'Robot',
    words: ['robot', 'mech', 'android', 'cyborg', 'bot', 'droid', 'gundam', '机器人', 'ロボット', '로봇', 'robô', 'robote'],
  },
  {
    kind: 'house',
    label: 'House',
    words: ['house', 'cottage', 'cabin', 'villa', 'home', 'building', 'castle', 'hut', '房子', '小屋', '家', '집', 'maison', 'haus', 'casa'],
  },
  {
    kind: 'tree',
    label: 'Tree',
    words: ['bonsai', 'pine', 'oak', 'forest', 'tree', 'palm', 'wood', 'plant', '树', '松树', '木', '나무', 'arbre', 'baum', 'árbol'],
  },
  {
    kind: 'planet',
    label: 'Planet',
    words: ['saturn', 'planet', 'globe', 'earth', 'mars', 'jupiter', 'world', 'orb', 'moon', '星球', '土星', '地球', '惑星', '행성', 'planète', 'planeta'],
  },
  {
    kind: 'crystal',
    label: 'Crystal',
    words: ['crystal', 'gem', 'diamond', 'quartz', 'emerald', 'ruby', 'shard', 'mineral', 'jewel', '水晶', '宝石', 'クリスタル', '보석', 'cristal', 'kristall'],
  },
  {
    kind: 'headphones',
    label: 'Headphones',
    words: ['headphones', 'headphone', 'headset', 'earphones', 'earbuds', 'audio', '耳机', 'ヘッドホン', '헤드폰', 'casque', 'kopfhörer', 'auriculares'],
  },
  {
    kind: 'trophy',
    label: 'Trophy',
    words: ['trophy', 'chalice', 'champion', 'award', 'medal', 'cup', 'crown', '奖杯', 'トロフィー', '트로피', 'trophée', 'pokal', 'trofeo'],
  },
];

const COLOR_MODIFIERS: { words: string[]; hex: string; accent: string }[] = [
  { words: ['gold', 'golden', 'brass', 'amber', '金'], hex: '#F59E0B', accent: '#FEF08A' },
  { words: ['red', 'crimson', 'scarlet', 'ruby', '红', '赤'], hex: '#EF4444', accent: '#FCA5A5' },
  { words: ['emerald', 'green', 'jade', 'forest', 'lime', '绿', '緑'], hex: '#10B981', accent: '#6EE7B7' },
  { words: ['purple', 'violet', 'amethyst', 'lavender', '紫'], hex: '#8B5CF6', accent: '#C4B5FD' },
  { words: ['pink', 'rose', 'magenta', '粉'], hex: '#EC4899', accent: '#22D3EE' },
  { words: ['orange', 'copper', 'bronze', 'sunset', '橙'], hex: '#F97316', accent: '#FDBA74' },
  { words: ['black', 'obsidian', 'dark', 'shadow', 'stealth', '黑'], hex: '#1E293B', accent: '#22D3EE' },
  { words: ['silver', 'chrome', 'white', 'snow', '银', '白'], hex: '#E2E8F0', accent: '#38BDF8' },
  { words: ['blue', 'cyan', 'teal', 'aqua', 'ice', '蓝', '青'], hex: '#06B6D4', accent: '#67E8F9' },
];

const DEFAULT_PALETTES: Record<ProceduralObjectKind, ProceduralPalette> = {
  jet: { primary: '#E2E8F0', secondary: '#334155', accent: '#22D3EE', dark: '#0F172A', metalness: 0.78, roughness: 0.24, emissiveIntensity: 1.1 },
  drone: { primary: '#1E293B', secondary: '#475569', accent: '#22D3EE', dark: '#020617', metalness: 0.76, roughness: 0.28, emissiveIntensity: 1.25 },
  helmet: { primary: '#CBD5E1', secondary: '#334155', accent: '#38BDF8', dark: '#0F172A', metalness: 0.85, roughness: 0.18, emissiveIntensity: 1.1 },
  sword: { primary: '#E2E8F0', secondary: '#D97706', accent: '#38BDF8', dark: '#1E293B', metalness: 0.92, roughness: 0.16, emissiveIntensity: 0.9 },
  car: { primary: '#EF4444', secondary: '#1E293B', accent: '#38BDF8', dark: '#0F172A', metalness: 0.72, roughness: 0.22, emissiveIntensity: 0.95 },
  robot: { primary: '#CBD5E1', secondary: '#475569', accent: '#22D3EE', dark: '#0F172A', metalness: 0.68, roughness: 0.28, emissiveIntensity: 1.15 },
  house: { primary: '#F8FAFC', secondary: '#DC2626', accent: '#FBBF24', dark: '#78350F', metalness: 0.08, roughness: 0.72, emissiveIntensity: 0.85 },
  tree: { primary: '#10B981', secondary: '#78350F', accent: '#34D399', dark: '#451A03', metalness: 0.05, roughness: 0.82, emissiveIntensity: 0.0 },
  planet: { primary: '#38BDF8', secondary: '#F59E0B', accent: '#A855F7', dark: '#0F172A', metalness: 0.12, roughness: 0.62, emissiveIntensity: 0.35 },
  crystal: { primary: '#6366F1', secondary: '#22D3EE', accent: '#A5F3FC', dark: '#1E293B', metalness: 0.25, roughness: 0.08, emissiveIntensity: 0.8 },
  headphones: { primary: '#1E293B', secondary: '#94A3B8', accent: '#22D3EE', dark: '#020617', metalness: 0.64, roughness: 0.32, emissiveIntensity: 0.75 },
  trophy: { primary: '#FBBF24', secondary: '#B45309', accent: '#FEF08A', dark: '#0F172A', metalness: 0.95, roughness: 0.18, emissiveIntensity: 0.45 },
  sculpture: { primary: '#06B6D4', secondary: '#6366F1', accent: '#67E8F9', dark: '#0F172A', metalness: 0.62, roughness: 0.24, emissiveIntensity: 0.7 },
};

function matchesKeyword(prompt: string, word: string): boolean {
  if (/^[a-z0-9 ]+$/i.test(word)) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(prompt);
  }
  return prompt.includes(word);
}

export function parsePromptToBlueprint(rawPrompt: string): ProceduralBlueprint {
  const prompt = rawPrompt.trim().toLowerCase();
  let kind: ProceduralObjectKind = 'sculpture';
  let matchedKeyword = 'prism';
  let label = 'Sculpture';

  for (const rule of KEYWORD_RULES) {
    const hit = rule.words.find((w) => matchesKeyword(prompt, w));
    if (hit) {
      kind = rule.kind;
      matchedKeyword = hit;
      label = rule.label;
      break;
    }
  }

  const palette: ProceduralPalette = { ...DEFAULT_PALETTES[kind] };

  // Apply color adjectives
  for (const mod of COLOR_MODIFIERS) {
    if (mod.words.some((w) => prompt.includes(w))) {
      palette.primary = mod.hex;
      palette.accent = mod.accent;
      break;
    }
  }

  // Apply surface finish modifiers
  if (prompt.includes('matte') || prompt.includes('clay') || prompt.includes('wood')) {
    palette.metalness = 0.06;
    palette.roughness = 0.85;
  } else if (prompt.includes('chrome') || prompt.includes('metal') || prompt.includes('steel') || prompt.includes('gold')) {
    palette.metalness = 0.94;
    palette.roughness = 0.14;
  } else if (prompt.includes('neon') || prompt.includes('glow') || prompt.includes('cyber')) {
    palette.emissiveIntensity = 1.2;
  }

  return { kind, palette, matchedKeyword, label };
}

export const QUICK_OBJECT_PROMPTS: { kind: ProceduralObjectKind; prompt: string }[] = [
  { kind: 'drone', prompt: 'cyber stealth drone' },
  { kind: 'helmet', prompt: 'sci-fi visor helmet' },
  { kind: 'jet', prompt: 'cyber spaceship' },
  { kind: 'sword', prompt: 'neon sword' },
  { kind: 'car', prompt: 'red sports car' },
  { kind: 'robot', prompt: 'mecha robot' },
  { kind: 'planet', prompt: 'saturn planet' },
  { kind: 'trophy', prompt: 'gold trophy' },
  { kind: 'crystal', prompt: 'emerald crystal' },
  { kind: 'house', prompt: 'cozy house' },
];
