/**
 * Safe runtime feature detection & fallbacks for older browsers (iOS 13 / 14 / 14.6 Safari).
 * Keeps modern desktop & mobile features untouched when natively available.
 */

export function safeClone<T>(value: T): T {
  if (typeof globalThis !== 'undefined' && typeof (globalThis as { structuredClone?: unknown }).structuredClone === 'function') {
    try {
      return (globalThis as unknown as { structuredClone: <U>(v: U) => U }).structuredClone(value);
    } catch {
      // Fall through to JSON clone
    }
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext || win.webkitAudioContext || null;
}

export function supportsWebGpu(): boolean {
  return typeof navigator !== 'undefined' && typeof (navigator as { gpu?: unknown }).gpu !== 'undefined';
}

export function supportsOffscreenCanvas(): boolean {
  return typeof OffscreenCanvas !== 'undefined';
}

export function supportsEyeDropper(): boolean {
  return typeof window !== 'undefined' && 'EyeDropper' in window;
}

export function supportsMediaRecorder(): boolean {
  return typeof MediaRecorder !== 'undefined';
}

export function supportsClipboardWrite(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function'
  );
}

export function createCanvas2D(
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D | null } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return { canvas, ctx: canvas.getContext('2d') };
}
