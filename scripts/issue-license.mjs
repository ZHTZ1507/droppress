#!/usr/bin/env node
/**
 * DropPress Standalone Offline License Key Generator (ECDSA P-256 / SHA-256)
 * Zero external dependencies — uses only Node.js built-in modules.
 *
 * Usage:
 *   node scripts/issue-license.mjs keygen [--out keys] [--force]
 *   node scripts/issue-license.mjs issue --email buyer@example.com --order ORD-1042 [--key keys/private.jwk.json]
 *   node scripts/issue-license.mjs verify --license DROP-PRO-<payload>.<sig> [--pub keys/public.jwk.json]
 *
 * Environment variable override for serverless / CI webhook fulfillment:
 *   DROPPRESS_PRIVATE_JWK  (raw JSON string of private EC JWK)
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const LICENSE_PREFIX = 'DROP-PRO-';

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function toBase64Url(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function loadPrivateJwk(keyPath) {
  if (process.env.DROPPRESS_PRIVATE_JWK) {
    return JSON.parse(process.env.DROPPRESS_PRIVATE_JWK);
  }
  const resolved = path.resolve(keyPath || path.join('keys', 'private.jwk.json'));
  if (!fs.existsSync(resolved)) {
    throw new Error(
      `Private key not found at "${resolved}". Run "node scripts/issue-license.mjs keygen" first or set DROPPRESS_PRIVATE_JWK.`
    );
  }
  return JSON.parse(fs.readFileSync(resolved, 'utf8'));
}

function loadPublicJwk(pubPath) {
  const resolved = path.resolve(pubPath || path.join('keys', 'public.jwk.json'));
  if (!fs.existsSync(resolved)) {
    throw new Error(`Public key not found at "${resolved}". Run "node scripts/issue-license.mjs keygen" first.`);
  }
  return JSON.parse(fs.readFileSync(resolved, 'utf8'));
}

function runKeygen(args) {
  const outDir = path.resolve(typeof args.out === 'string' ? args.out : 'keys');
  const privFile = path.join(outDir, 'private.jwk.json');
  const pubFile = path.join(outDir, 'public.jwk.json');

  if ((fs.existsSync(privFile) || fs.existsSync(pubFile)) && !args.force) {
    throw new Error(`Key files already exist in "${outDir}". Pass --force to overwrite them.`);
  }

  fs.mkdirSync(outDir, { recursive: true });

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'P-256',
  });

  const publicJwk = publicKey.export({ format: 'jwk' });
  const privateJwk = privateKey.export({ format: 'jwk' });

  // Strip optional fields and keep exact canonical JWK shape
  const cleanPublic = {
    kty: publicJwk.kty,
    crv: publicJwk.crv,
    x: publicJwk.x,
    y: publicJwk.y,
    ext: true,
    key_ops: ['verify'],
  };

  const cleanPrivate = {
    kty: privateJwk.kty,
    crv: privateJwk.crv,
    x: privateJwk.x,
    y: privateJwk.y,
    d: privateJwk.d,
    ext: true,
    key_ops: ['sign'],
  };

  fs.writeFileSync(pubFile, JSON.stringify(cleanPublic, null, 2) + '\n', { mode: 0o644 });
  fs.writeFileSync(privFile, JSON.stringify(cleanPrivate, null, 2) + '\n', { mode: 0o600 });

  console.log('Generated ECDSA P-256 keypair:');
  console.log(`  Public key : ${pubFile}`);
  console.log(`  Private key: ${privFile} (KEEP SECRET — gitignored)`);
  console.log('\nPaste this public JWK into src/lib/licenseConfig.ts:');
  console.log(JSON.stringify(cleanPublic, null, 2));
}

function runIssue(args) {
  const email = typeof args.email === 'string' ? args.email.trim().toLowerCase() : '';
  const orderId =
    typeof args.order === 'string' && args.order.trim()
      ? args.order.trim()
      : `ORD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  if (!email || !email.includes('@')) {
    throw new Error('Provide a valid buyer email via --email buyer@example.com');
  }

  const privateJwk = loadPrivateJwk(typeof args.key === 'string' ? args.key : undefined);
  const privateKey = crypto.createPrivateKey({ key: privateJwk, format: 'jwk' });

  const payload = {
    v: 1,
    tier: 'pro',
    email,
    orderId,
    iat: Math.floor(Date.now() / 1000),
  };

  const payloadEncoded = toBase64Url(JSON.stringify(payload));
  // Web Crypto ECDSA verify expects IEEE P1363 raw (r || s) 64-byte signatures
  const signature = crypto.sign('sha256', Buffer.from(payloadEncoded, 'utf8'), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });

  const licenseKey = `${LICENSE_PREFIX}${payloadEncoded}.${toBase64Url(signature)}`;

  if (args.json) {
    console.log(JSON.stringify({ licenseKey, payload }, null, 2));
  } else {
    console.log(licenseKey);
  }
}

function runVerify(args) {
  const raw = typeof args.license === 'string' ? args.license.trim() : '';
  if (!raw.startsWith(LICENSE_PREFIX)) {
    throw new Error(`License key must start with "${LICENSE_PREFIX}".`);
  }

  const body = raw.slice(LICENSE_PREFIX.length);
  const dotIdx = body.indexOf('.');
  if (dotIdx <= 0 || dotIdx === body.length - 1 || body.indexOf('.', dotIdx + 1) !== -1) {
    throw new Error('Malformed license key structure. Expected <payload>.<signature>.');
  }

  const payloadEncoded = body.slice(0, dotIdx);
  const sigEncoded = body.slice(dotIdx + 1);
  const sigBuffer = fromBase64Url(sigEncoded);

  const publicJwk = loadPublicJwk(typeof args.pub === 'string' ? args.pub : undefined);
  const publicKey = crypto.createPublicKey({ key: publicJwk, format: 'jwk' });

  const isValid = crypto.verify(
    'sha256',
    Buffer.from(payloadEncoded, 'utf8'),
    {
      key: publicKey,
      dsaEncoding: 'ieee-p1363',
    },
    sigBuffer
  );

  if (!isValid) {
    console.error('INVALID signature.');
    process.exit(1);
  }

  const payload = JSON.parse(fromBase64Url(payloadEncoded).toString('utf8'));
  console.log('VALID DropPress Pro license:');
  console.log(JSON.stringify(payload, null, 2));
}

function printHelp() {
  console.log(`DropPress Offline License CLI (ECDSA P-256 / SHA-256)

Commands:
  keygen [--out keys] [--force]
      Generate a new ECDSA P-256 keypair in JSON Web Key (JWK) format.

  issue --email <email> [--order <orderId>] [--key <private.jwk.json>] [--json]
      Sign a buyer license payload into a DROP-PRO-<payload>.<sig> key.

  verify --license <DROP-PRO-...> [--pub <public.jwk.json>]
      Verify a license key offline against the public key.
`);
}

try {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];

  if (!cmd || args.help || args.h) {
    printHelp();
  } else if (cmd === 'keygen') {
    runKeygen(args);
  } else if (cmd === 'issue') {
    runIssue(args);
  } else if (cmd === 'verify') {
    runVerify(args);
  } else {
    console.error(`Unknown command: "${cmd}"\n`);
    printHelp();
    process.exit(1);
  }
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
