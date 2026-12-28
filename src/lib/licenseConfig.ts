/**
 * ECDSA P-256 public verification key for DropPress Pro licenses.
 *
 * SECURITY: Only the PUBLIC key belongs in client-side source code.
 * The private signing key lives strictly outside the repo and is used by
 * the standalone CLI script: `scripts/issue-license.mjs`.
 */
export const IS_PUBLIC_BETA = true;

export const LICENSE_PREFIX = 'DROP-PRO-';

export const LICENSE_STORAGE_KEY = 'droppress.license.v1';

export const PUBLIC_VERIFICATION_JWK: JsonWebKey = {
  kty: 'EC',
  crv: 'P-256',
  x: 'CXC80JOkjneJ84ntd8Pnpjmpt1_f1JDA1RQSIFVN9Fk',
  y: 'FXdIyOI6Se9gdq2u_P12Zbv9rQshP2O1fTMqlJ5KhKQ',
  ext: true,
  key_ops: ['verify'],
};
