/**
 * ECDSA P-256 public verification key for DropPress Pro licenses.
 *
 * SECURITY: Only the PUBLIC key belongs in client-side source code.
 * The private signing key lives strictly outside the repo and is used by
 * the standalone CLI script: `scripts/issue-license.mjs`.
 */
/**
 * Open Public Beta toggle.
 * Set to `false` when ready to re-enable paid licensing and the ProModal paywall.
 */
export const IS_PUBLIC_BETA = true;

export const LICENSE_PREFIX = 'DROP-PRO-';

export const LICENSE_STORAGE_KEY = 'droppress.license.v1';

export const PUBLIC_VERIFICATION_JWK: JsonWebKey = {
  kty: 'EC',
  crv: 'P-256',
  x: '95j64T50AewflJH9TX0pbgSNKK-1Dfj8EJpqub11ZR8',
  y: 'QyzkQOxy0Xda8vranEZOVcrT-wCckjK2Pq-4DkPFozc',
  ext: true,
  key_ops: ['verify'],
};
