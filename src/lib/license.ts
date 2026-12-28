import { LICENSE_PREFIX, LICENSE_STORAGE_KEY, PUBLIC_VERIFICATION_JWK } from './licenseConfig';
import type { LicensePayload, VerifiedLicense } from './types';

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
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to verify license key.',
    };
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

export function clearStoredLicenseKey(): void {
  try {
    window.localStorage.removeItem(LICENSE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
