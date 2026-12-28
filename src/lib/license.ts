import { LICENSE_PREFIX, LICENSE_STORAGE_KEY, PUBLIC_VERIFICATION_JWK } from './licenseConfig';
import type { LicensePayload, VerifiedLicense } from './types';

export const MAX_DEVICES_PER_LICENSE = 2;
export const DEVICE_INSTANCE_KEY = 'droppress.device.instance.v1';
export const LICENSE_CACHE_KEY = 'droppress.license.cache.v1';

const LEMON_ACTIVATE_URL = 'https://api.lemonsqueezy.com/v1/licenses/activate';
const LEMON_DEACTIVATE_URL = 'https://api.lemonsqueezy.com/v1/licenses/deactivate';

export interface VerifyResult {
  ok: boolean;
  license?: VerifiedLicense;
  error?: string;
}

export function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) {
    throw new Error('Invalid base64url characters in license key.');
  }
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);

  let binary: string;
  if (typeof globalThis.atob === 'function') {
    binary = globalThis.atob(padded);
  } else {
    throw new Error('Base64 decoder unavailable in this environment.');
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return globalThis.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function parseLicenseStructure(rawKey: string): {
  cleaned: string;
  payloadEncoded: string;
  signatureEncoded: string;
  payload: LicensePayload;
} {
  const cleaned = rawKey.trim().replace(/\s+/g, '');
  if (!cleaned.startsWith(LICENSE_PREFIX)) {
    throw new Error(`License key must start with "${LICENSE_PREFIX}".`);
  }

  const body = cleaned.slice(LICENSE_PREFIX.length);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0 || dotIdx === body.length - 1 || body.indexOf('.', dotIdx + 1) !== -1) {
    throw new Error('Invalid key format. Expected DROP-PRO-<payload>.<signature>.');
  }

  const payloadEncoded = body.slice(0, dotIdx);
  const signatureEncoded = body.slice(dotIdx + 1);

  const payloadBytes = base64UrlToBytes(payloadEncoded);
  const decodedText = new TextDecoder().decode(payloadBytes);

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodedText);
  } catch {
    throw new Error('License payload is corrupted or unreadable.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('License payload is invalid.');
  }

  const p = parsed as Record<string, unknown>;
  if (
    p.v !== 1 ||
    p.tier !== 'pro' ||
    typeof p.email !== 'string' ||
    !p.email.includes('@') ||
    typeof p.orderId !== 'string' ||
    typeof p.iat !== 'number'
  ) {
    throw new Error('License payload is missing required Pro entitlement fields.');
  }

  return {
    cleaned,
    payloadEncoded,
    signatureEncoded,
    payload: {
      v: p.v,
      tier: 'pro',
      email: p.email,
      orderId: p.orderId,
      iat: p.iat,
    },
  };
}

/**
 * Generates or loads a stable device instance name stored in localStorage so
 * Lemon Squeezy counts seats accurately per browser/device (2-device limit).
 */
export function getOrCreateDeviceInstanceName(storage?: Storage): string {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  try {
    const existing = store?.getItem(DEVICE_INSTANCE_KEY);
    if (existing && existing.trim().length > 0) {
      return existing.trim();
    }
  } catch {
    // ignore storage read failure
  }

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const platform = /Mac/i.test(ua)
    ? 'macOS'
    : /Win/i.test(ua)
      ? 'Windows'
      : /Linux/i.test(ua)
        ? 'Linux'
        : /iPhone|iPad/i.test(ua)
          ? 'iOS'
          : /Android/i.test(ua)
            ? 'Android'
            : 'Device';
  const randBytes = new Uint8Array(4);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(randBytes);
  } else {
    for (let i = 0; i < randBytes.length; i++) {
      randBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const suffix = Array.from(randBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const name = `DropPress-${platform}-${suffix}`;

  try {
    store?.setItem(DEVICE_INSTANCE_KEY, name);
  } catch {
    // ignore storage write failure
  }
  return name;
}

/**
 * Offline cryptographic verification for signed DROP-PRO-... ECDSA P-256 keys.
 */
export async function verifyLicenseKey(
  rawKey: string,
  publicJwk: JsonWebKey = PUBLIC_VERIFICATION_JWK
): Promise<VerifyResult> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) {
      return {
        ok: false,
        error: 'Web Crypto API is unavailable in this browser context (requires HTTPS or localhost).',
      };
    }

    const { cleaned, payloadEncoded, signatureEncoded, payload } = parseLicenseStructure(rawKey);
    const sigBytes = base64UrlToBytes(signatureEncoded);

    // ECDSA P-256 IEEE P1363 raw signature must be exactly 64 bytes (r || s)
    if (sigBytes.byteLength !== 64) {
      return {
        ok: false,
        error: 'Invalid signature length for ECDSA P-256.',
      };
    }

    const cryptoKey = await subtle.importKey(
      'jwk',
      publicJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );

    const dataBytes = new TextEncoder().encode(payloadEncoded);
    const valid = await subtle.verify(
      { name: 'ECDSA', hash: { name: 'SHA-256' } },
      cryptoKey,
      sigBytes,
      dataBytes
    );

    if (!valid) {
      return {
        ok: false,
        error: 'Cryptographic signature verification failed. This key is not authentic.',
      };
    }

    return {
      ok: true,
      license: {
        key: cleaned,
        payload,
        verifiedAt: Date.now(),
        activation: {
          provider: 'ecdsa',
          instanceName: getOrCreateDeviceInstanceName(),
          activationLimit: MAX_DEVICES_PER_LICENSE,
          activationUsage: 1,
        },
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to verify license key.',
    };
  }
}

interface LemonSqueezyActivationResponse {
  activated?: boolean;
  error?: string | null;
  license_key?: {
    status?: string;
    activation_limit?: number | null;
    activation_usage?: number;
  };
  instance?: {
    id?: string;
    name?: string;
  };
  meta?: {
    order_id?: number | string;
    customer_email?: string;
    variant_name?: string;
  };
}

/**
 * Unified activation entry point:
 * - DROP-PRO-... keys verify offline with our embedded ECDSA P-256 public key.
 * - Lemon Squeezy keys activate via the public License Activation API with a
 *   persistent device instance_name and strict 2-device anti-sharing check,
 *   then cache locally so Pro keeps working offline.
 */
export async function activateLicenseKey(
  rawKey: string,
  options?: { fetchImpl?: typeof fetch; storage?: Storage }
): Promise<VerifyResult> {
  const trimmed = rawKey.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please paste a valid license key to activate.' };
  }

  // Offline ECDSA P-256 fallback path preserves all existing DROP-PRO-... keys
  if (trimmed.replace(/\s+/g, '').startsWith(LICENSE_PREFIX)) {
    return verifyLicenseKey(trimmed);
  }

  const fetchFn = options?.fetchImpl ?? globalThis.fetch;
  if (typeof fetchFn !== 'function') {
    return {
      ok: false,
      error: 'Network verification unavailable in this environment. Use an offline DROP-PRO-... key.',
    };
  }

  const instanceName = getOrCreateDeviceInstanceName(options?.storage);
  try {
    const body = new URLSearchParams({
      license_key: trimmed,
      instance_name: instanceName,
    });

    const response = await fetchFn(LEMON_ACTIVATE_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    let data: LemonSqueezyActivationResponse = {};
    try {
      data = (await response.json()) as LemonSqueezyActivationResponse;
    } catch {
      return { ok: false, error: 'Unexpected response from license server.' };
    }

    const usage = data.license_key?.activation_usage ?? 0;
    const rawLimit = data.license_key?.activation_limit;
    const limit = typeof rawLimit === 'number' && rawLimit > 0 ? rawLimit : MAX_DEVICES_PER_LICENSE;

    if (!response.ok || !data.activated) {
      const apiErr = (data.error || '').toLowerCase();
      if (apiErr.includes('limit') || usage >= MAX_DEVICES_PER_LICENSE) {
        return {
          ok: false,
          error: `Device limit reached (${usage || MAX_DEVICES_PER_LICENSE}/${limit} devices). Deactivate Pro on another device first.`,
        };
      }
      return {
        ok: false,
        error: data.error || 'License activation failed. Check your key and try again.',
      };
    }

    if (usage > MAX_DEVICES_PER_LICENSE) {
      return {
        ok: false,
        error: `This license has exceeded the ${MAX_DEVICES_PER_LICENSE}-device anti-sharing limit (${usage}/${limit}).`,
      };
    }

    const verified: VerifiedLicense = {
      key: trimmed,
      payload: {
        v: 1,
        tier: 'pro',
        email: data.meta?.customer_email || 'licensed@customer.local',
        orderId: data.meta?.order_id ? `LS-${data.meta.order_id}` : 'LS-VERIFIED',
        iat: Math.floor(Date.now() / 1000),
      },
      verifiedAt: Date.now(),
      activation: {
        provider: 'lemonsqueezy',
        instanceId: data.instance?.id,
        instanceName: data.instance?.name || instanceName,
        activationLimit: Math.min(limit, MAX_DEVICES_PER_LICENSE),
        activationUsage: Math.max(1, usage),
        variantName: data.meta?.variant_name,
      },
    };

    saveCachedLicense(verified, options?.storage);
    return { ok: true, license: verified };
  } catch {
    return {
      ok: false,
      error: 'Could not reach the license server. Check your internet connection for first-time activation.',
    };
  }
}

export async function deactivateLicenseKey(
  license: VerifiedLicense | null,
  options?: { fetchImpl?: typeof fetch; storage?: Storage }
): Promise<void> {
  if (
    license?.activation?.provider === 'lemonsqueezy' &&
    license.activation.instanceId &&
    typeof (options?.fetchImpl ?? globalThis.fetch) === 'function'
  ) {
    try {
      const fetchFn = options?.fetchImpl ?? globalThis.fetch;
      const body = new URLSearchParams({
        license_key: license.key,
        instance_id: license.activation.instanceId,
      });
      await fetchFn(LEMON_DEACTIVATE_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });
    } catch {
      // Allow local removal even if offline
    }
  }
  clearStoredLicenseKey(options?.storage);
}

export function saveCachedLicense(license: VerifiedLicense, storage?: Storage): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  try {
    store?.setItem(LICENSE_STORAGE_KEY, license.key.trim());
    store?.setItem(LICENSE_CACHE_KEY, JSON.stringify(license));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function loadCachedLicense(storage?: Storage): VerifiedLicense | null {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  try {
    const raw = store?.getItem(LICENSE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VerifiedLicense;
    if (
      parsed &&
      typeof parsed.key === 'string' &&
      parsed.payload?.tier === 'pro' &&
      typeof parsed.verifiedAt === 'number'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredLicenseKey(key: string): void {
  try {
    window.localStorage.setItem(LICENSE_STORAGE_KEY, key.trim());
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function loadStoredLicenseKey(): string | null {
  try {
    return window.localStorage.getItem(LICENSE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function clearStoredLicenseKey(storage?: Storage): void {
  const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  try {
    store?.removeItem(LICENSE_STORAGE_KEY);
    store?.removeItem(LICENSE_CACHE_KEY);
  } catch {
    // Ignore storage errors
  }
}
