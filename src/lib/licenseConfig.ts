/**
 * ECDSA P-256 public verification key for DropPress Pro licenses.
 *
 * SECURITY: Only the PUBLIC key belongs in client-side source code.
 * The private signing key lives strictly outside the repo and is used by
 * the standalone CLI script: `scripts/issue-license.mjs`.
 */
export const LICENSE_PREFIX = 'DROP-PRO-';

export const LICENSE_STORAGE_KEY = 'droppress.license.v1';

export const PUBLIC_VERIFICATION_JWK: JsonWebKey = {
  kty: 'EC',
  crv: 'P-256',
  x: 'UcCGutridW0NjeLdEnCV-8z2erQ1cqDFXB0efQ34zpE',
  y: 'xlTDWjZzkU2pV-CVpJ54hNgsBz6ENvZxR0HMbl57BxQ',
  ext: true,
  key_ops: ['verify'],
};
