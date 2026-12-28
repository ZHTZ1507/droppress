export interface TextStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  readingTimeSec: number;
  readingTimeLabel: string;
}

export function analyzeText(text: string): TextStats {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      words: 0,
      characters: 0,
      charactersNoSpaces: 0,
      sentences: 0,
      paragraphs: 0,
      readingTimeSec: 0,
      readingTimeLabel: '0s',
    };
  }

  const words = trimmed.split(/\s+/).filter(Boolean).length;
  // Also count CJK ideographs/kana/hangul as words for accurate Asian language metrics
  const cjkChars = (trimmed.match(/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/g) || []).length;
  const effectiveWords = cjkChars > words ? Math.round(cjkChars / 1.8) + Math.max(0, words - 1) : words;

  const sentences = trimmed.split(/[.!?。！？]+/).filter((s) => s.trim().length > 0).length;
  const paragraphs = trimmed.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length;
  const characters = text.length;
  const charactersNoSpaces = text.replace(/\s+/g, '').length;
  const readingTimeSec = Math.max(1, Math.round((effectiveWords / 220) * 60));
  const readingTimeLabel =
    readingTimeSec < 60
      ? `${readingTimeSec}s`
      : `${Math.floor(readingTimeSec / 60)}m ${readingTimeSec % 60}s`;

  return {
    words: effectiveWords,
    characters,
    charactersNoSpaces,
    sentences,
    paragraphs,
    readingTimeSec,
    readingTimeLabel,
  };
}

export type TextCaseMode =
  | 'upper'
  | 'lower'
  | 'title'
  | 'sentence'
  | 'camel'
  | 'snake'
  | 'kebab';

export function convertCase(text: string, mode: TextCaseMode): string {
  switch (mode) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
    case 'sentence':
      return text
        .toLowerCase()
        .replace(/(^\s*[a-z]|[.!?]\s+[a-z])/g, (m) => m.toUpperCase());
    case 'camel': {
      const words = text.trim().split(/[\s_\-]+/).filter(Boolean);
      return words
        .map((w, idx) => {
          const low = w.toLowerCase();
          return idx === 0 ? low : low.charAt(0).toUpperCase() + low.slice(1);
        })
        .join('');
    }
    case 'snake':
      return text
        .trim()
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .replace(/[\s\-]+/g, '_')
        .toLowerCase();
    case 'kebab':
      return text
        .trim()
        .replace(/([a-z])([A-Z])/g, '$1-$2')
        .replace(/[\s_]+/g, '-')
        .toLowerCase();
  }
}

export function cleanWhitespace(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function regexReplace(
  text: string,
  pattern: string,
  replacement: string,
  flags = 'gi'
): { result: string; count: number } {
  if (!pattern) return { result: text, count: 0 };
  const safeFlags = flags.includes('g') ? flags : `${flags}g`;
  const re = new RegExp(pattern, safeFlags);
  let count = 0;
  const result = text.replace(re, (...args) => {
    count++;
    return replacement.replace(/\$(\d)/g, (_, idx) => String(args[Number(idx)] ?? ''));
  });
  return { result, count };
}

/**
 * Lightweight 100% offline script + stopword language detector supporting all 8 DropPress locales.
 */
export function detectTextLanguage(text: string): { code: string; label: string } {
  const sample = text.trim();
  if (!sample) return { code: '—', label: 'No text' };

  if (/[\u3040-\u30ff]/.test(sample)) return { code: 'ja', label: 'Japanese' };
  if (/[\uac00-\ud7af]/.test(sample)) return { code: 'ko', label: 'Korean' };
  if (/[\u4e00-\u9fff]/.test(sample)) return { code: 'zh', label: 'Chinese' };

  const tokens = sample.toLowerCase().match(/\p{L}+/gu) || [];
  const scores: Record<string, { label: string; words: Set<string>; count: number }> = {
    en: { label: 'English', words: new Set(['the', 'and', 'is', 'to', 'of', 'in', 'for', 'that', 'with', 'this', 'are', 'you']), count: 0 },
    tl: { label: 'Tagalog', words: new Set(['ang', 'ng', 'sa', 'mga', 'na', 'at', 'ay', 'ako', 'ikaw', 'hindi', 'para', 'ito']), count: 0 },
    es: { label: 'Spanish', words: new Set(['el', 'la', 'de', 'que', 'y', 'en', 'los', 'las', 'por', 'para', 'con', 'una', 'es']), count: 0 },
    fr: { label: 'French', words: new Set(['le', 'la', 'les', 'de', 'des', 'et', 'est', 'en', 'un', 'une', 'pour', 'dans', 'que']), count: 0 },
    de: { label: 'German', words: new Set(['der', 'die', 'das', 'und', 'ist', 'in', 'zu', 'den', 'von', 'mit', 'für', 'ein', 'nicht']), count: 0 },
  };

  for (const tok of tokens) {
    for (const entry of Object.values(scores)) {
      if (entry.words.has(tok)) entry.count++;
    }
  }

  let bestCode = 'en';
  let bestCount = -1;
  for (const [code, entry] of Object.entries(scores)) {
    if (entry.count > bestCount) {
      bestCount = entry.count;
      bestCode = code;
    }
  }

  return bestCount <= 0
    ? { code: 'en', label: 'English (default)' }
    : { code: bestCode, label: scores[bestCode].label };
}

export type EnhanceMode = 'polish' | 'concise' | 'professional' | 'summarize' | 'bullets';

const FILLER_REPLACEMENTS: [RegExp, string][] = [
  [/\bin order to\b/gi, 'to'],
  [/\bdue to the fact that\b/gi, 'because'],
  [/\bat this point in time\b/gi, 'now'],
  [/\ba lot of\b/gi, 'many'],
  [/\bvery very\b/gi, 'extremely'],
  [/\bbasically,?\s+/gi, ''],
  [/\bactually,?\s+/gi, ''],
  [/\bjust wanted to\b/gi, 'wanted to'],
  [/\bkind of\b/gi, 'somewhat'],
  [/\bsort of\b/gi, 'somewhat'],
  [/\bmake sure\b/gi, 'ensure'],
  [/\bfix up\b/gi, 'resolve'],
];

const PROFESSIONAL_SWAPS: [RegExp, string][] = [
  [/\bhey guys\b/gi, 'Hello team'],
  [/\bhi guys\b/gi, 'Hello team'],
  [/\bhey\b/gi, 'Hello'],
  [/\basap\b/gi, 'at your earliest convenience'],
  [/\bcan't\b/gi, 'cannot'],
  [/\bwon't\b/gi, 'will not'],
  [/\bdon't\b/gi, 'do not'],
  [/\bgonna\b/gi, 'going to'],
  [/\bwanna\b/gi, 'want to'],
  [/\bthx\b|\bthanks!\b/gi, 'Thank you.'],
  [/\bawesome\b/gi, 'excellent'],
];

/**
 * 100% local deterministic NLP text enhancer & extractive summarizer (zero cloud calls).
 */
export function enhanceTextLocally(input: string, mode: EnhanceMode): string {
  let text = cleanWhitespace(input);
  if (!text) return '';

  // Fix spacing around punctuation and standalone "i"
  const fixPunctuation = (s: string) =>
    s
      .replace(/\s+([.,!?;:])/g, '$1')
      .replace(/([.,!?;:])([A-Za-z])/g, '$1 $2')
      .replace(/\bi\b/g, 'I')
      .replace(/(^|[.!?]\s+)([a-z])/g, (_, p, c) => `${p}${c.toUpperCase()}`)
      .replace(/([A-Za-z0-9])$/, '$1.');

  if (mode === 'polish') {
    return fixPunctuation(text);
  }

  if (mode === 'concise') {
    let out = text;
    for (const [re, rep] of FILLER_REPLACEMENTS) out = out.replace(re, rep);
    return fixPunctuation(cleanWhitespace(out));
  }

  if (mode === 'professional') {
    let out = text;
    for (const [re, rep] of FILLER_REPLACEMENTS) out = out.replace(re, rep);
    for (const [re, rep] of PROFESSIONAL_SWAPS) out = out.replace(re, rep);
    return fixPunctuation(cleanWhitespace(out));
  }

  if (mode === 'bullets') {
    const sentences = text
      .split(/(?<=[.!?])\s+|\n+/)
      .map((s) => s.replace(/^[-*•]\s*/, '').trim())
      .filter(Boolean);
    return sentences.map((s) => `• ${fixPunctuation(s)}`).join('\n');
  }

  // Extractive key-sentence summarizer using word frequency scoring
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (sentences.length <= 2) return fixPunctuation(text);

  const stop = new Set([
    'the', 'and', 'for', 'that', 'this', 'with', 'are', 'was', 'from', 'have', 'been', 'will',
    'your', 'about', 'into', 'they', 'their', 'what', 'when', 'where', 'which', 'would', 'there',
  ]);
  const freq = new Map<string, number>();
  for (const w of text.toLowerCase().match(/[a-z]{3,}/g) || []) {
    if (!stop.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
  }

  const scored = sentences.map((s, idx) => {
    const words = s.toLowerCase().match(/[a-z]{3,}/g) || [];
    const rawScore = words.reduce((sum, w) => sum + (freq.get(w) || 0), 0);
    const normScore = words.length > 0 ? rawScore / Math.sqrt(words.length) : 0;
    const positionBoost = idx === 0 ? 1.25 : 1;
    return { s, idx, score: normScore * positionBoost };
  });

  const keepCount = Math.max(1, Math.min(3, Math.ceil(sentences.length * 0.4)));
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, keepCount)
    .sort((a, b) => a.idx - b.idx)
    .map((x) => x.s)
    .join(' ');
}
