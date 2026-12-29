/**
 * Canonical public URLs for DropPress sharing and beta feedback.
 */
export const DROPPRESS_SHARE_URL = 'https://droppress.vercel.app';
export const DROPPRESS_REPO_URL = 'https://github.com/ZHTZ1507/droppress';
export const DROPPRESS_ISSUES_URL = 'https://github.com/ZHTZ1507/droppress/issues';

/**
 * Copies text to the clipboard using the async Clipboard API with a safe DOM fallback
 * for older browsers or restricted iframe contexts.
 */
export async function copyTextSafely(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'true');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    area.style.pointerEvents = 'none';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
