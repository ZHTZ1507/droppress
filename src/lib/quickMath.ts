export type QuickMathResult =
  | { ok: true; value: number; formatted: string; expression: string }
  | { ok: false };

export interface ScratchpadLineEval {
  lineNumber: number;
  raw: string;
  expression: string;
  value: number;
  formatted: string;
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'id'; value: string }
  | { type: 'op'; value: string }
  | { type: 'paren'; value: '(' | ')' };

const CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  log: Math.log10,
  ln: Math.log,
};

export function formatQuickNumber(value: number): string {
  if (!Number.isFinite(value)) return 'NaN';
  if (Math.abs(value) < 1e-12) return '0';
  const rounded = Number(value.toPrecision(12));
  if (Math.abs(rounded) >= 1e12 || (Math.abs(rounded) > 0 && Math.abs(rounded) < 1e-6)) {
    return rounded.toExponential(4).replace(/\.?0+e/, 'e');
  }
  return Number(rounded.toFixed(6)).toString();
}

function tokenize(input: string): { tokens: Token[]; hasOperation: boolean } | null {
  const cleaned = input
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/(\d),(\d{3})(?!\d)/g, '$1$2')
    .replace(/=\s*$/, '')
    .trim();

  if (!cleaned) return null;

  const tokens: Token[] = [];
  let hasOperation = false;
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (/\d/.test(ch) || (ch === '.' && i + 1 < cleaned.length && /\d/.test(cleaned[i + 1]))) {
      let numStr = '';
      let dotCount = 0;
      while (i < cleaned.length && (/\d/.test(cleaned[i]) || cleaned[i] === '.')) {
        if (cleaned[i] === '.') {
          dotCount += 1;
          if (dotCount > 1) return null;
        }
        numStr += cleaned[i];
        i += 1;
      }
      const num = Number(numStr);
      if (!Number.isFinite(num)) return null;
      tokens.push({ type: 'num', value: num });
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < cleaned.length && /[a-zA-Z0-9_]/.test(cleaned[i])) {
        id += cleaned[i];
        i += 1;
      }
      const lower = id.toLowerCase();
      if (!(lower in CONSTANTS) && !(lower in FUNCTIONS)) return null;
      hasOperation = true;
      tokens.push({ type: 'id', value: lower });
      continue;
    }

    if ('+-*/^%'.includes(ch)) {
      hasOperation = true;
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i += 1;
      continue;
    }

    return null;
  }

  return { tokens, hasOperation };
}

class Parser {
  private pos = 0;
  private readonly tokens: Token[];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private consume(): Token {
    return this.tokens[this.pos++];
  }

  parse(): number | null {
    const val = this.parseAddSub();
    if (val === null || this.pos !== this.tokens.length || !Number.isFinite(val)) {
      return null;
    }
    return val;
  }

  private parseAddSub(): number | null {
    let left = this.parseMulDiv();
    if (left === null) return null;
    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        this.consume();
        const right = this.parseMulDiv();
        if (right === null) return null;
        left = tok.value === '+' ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  }

  private parseMulDiv(): number | null {
    let left = this.parsePower();
    if (left === null) return null;
    while (true) {
      const tok = this.peek();
      if (tok?.type === 'op' && (tok.value === '*' || tok.value === '/' || tok.value === '%')) {
        this.consume();
        const right = this.parsePower();
        if (right === null) return null;
        if (tok.value === '*') left *= right;
        else if (tok.value === '/') {
          if (right === 0) return null;
          left /= right;
        } else {
          if (right === 0) return null;
          left %= right;
        }
      } else {
        break;
      }
    }
    return left;
  }

  private parsePower(): number | null {
    const base = this.parseUnary();
    if (base === null) return null;
    const tok = this.peek();
    if (tok?.type === 'op' && tok.value === '^') {
      this.consume();
      const exp = this.parsePower();
      if (exp === null) return null;
      return Math.pow(base, exp);
    }
    return base;
  }

  private parseUnary(): number | null {
    const tok = this.peek();
    if (tok?.type === 'op' && (tok.value === '+' || tok.value === '-')) {
      this.consume();
      const inner = this.parseUnary();
      if (inner === null) return null;
      return tok.value === '-' ? -inner : inner;
    }
    return this.parsePrimary();
  }

  private parsePrimary(): number | null {
    const tok = this.peek();
    if (!tok) return null;

    if (tok.type === 'num') {
      this.consume();
      // Support percentage suffix e.g. 20% -> 0.2 when not followed by number/paren
      const next = this.peek();
      if (
        next?.type === 'op' &&
        next.value === '%' &&
        (!this.tokens[this.pos + 1] ||
          (this.tokens[this.pos + 1].type === 'op' && this.tokens[this.pos + 1].value !== '%') ||
          (this.tokens[this.pos + 1].type === 'paren' && this.tokens[this.pos + 1].value === ')'))
      ) {
        this.consume();
        return tok.value / 100;
      }
      return tok.value;
    }

    if (tok.type === 'id') {
      this.consume();
      if (tok.value in CONSTANTS) {
        return CONSTANTS[tok.value];
      }
      const fn = FUNCTIONS[tok.value];
      if (!fn) return null;
      const open = this.peek();
      if (open?.type !== 'paren' || open.value !== '(') return null;
      this.consume();
      const arg = this.parseAddSub();
      if (arg === null) return null;
      const close = this.peek();
      if (close?.type !== 'paren' || close.value !== ')') return null;
      this.consume();
      return fn(arg);
    }

    if (tok.type === 'paren' && tok.value === '(') {
      this.consume();
      const inner = this.parseAddSub();
      if (inner === null) return null;
      const close = this.peek();
      if (close?.type !== 'paren' || close.value !== ')') return null;
      this.consume();
      return inner;
    }

    return null;
  }
}

export function evaluateQuickExpression(
  input: string,
  options?: { allowBareNumber?: boolean }
): QuickMathResult {
  const tokenized = tokenize(input);
  if (!tokenized || tokenized.tokens.length === 0) return { ok: false };
  if (!options?.allowBareNumber && !tokenized.hasOperation) return { ok: false };

  const parser = new Parser(tokenized.tokens);
  const value = parser.parse();
  if (value === null) return { ok: false };

  return {
    ok: true,
    value,
    formatted: formatQuickNumber(value),
    expression: input.trim().replace(/=\s*$/, '').trim(),
  };
}

export function evaluateScratchpadLines(text: string): ScratchpadLineEval[] {
  const lines = text.split(/\r?\n/);
  const results: ScratchpadLineEval[] = [];

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    // Strip optional trailing inline comment or label prefix (`Width: 1920 * 0.75`)
    const withoutComment = trimmed.replace(/\s+\/\/.*$/, '').trim();
    const colonIdx = withoutComment.indexOf(':');
    const candidate =
      colonIdx > 0 && colonIdx < withoutComment.length - 1
        ? withoutComment.slice(colonIdx + 1).trim()
        : withoutComment;

    const evaluated = evaluateQuickExpression(candidate);
    if (evaluated.ok) {
      results.push({
        lineNumber: index + 1,
        raw: rawLine,
        expression: evaluated.expression,
        value: evaluated.value,
        formatted: evaluated.formatted,
      });
    }
  });

  return results;
}
