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
