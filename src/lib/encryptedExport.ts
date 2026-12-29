/**
 * Real Web Crypto AES-256-GCM + PBKDF2 password-protected self-contained offline viewer.
 * Used when exporting a password-locked PDF bundle (since stock pdf-lib v1.17 does not ship
 * native RC4/AES PDF encryption streams).
 */

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EncryptedPayload {
  saltB64: string;
  ivB64: string;
  cipherB64: string;
  iterations: number;
  filename: string;
  mimeType: string;
}

export async function encryptBytesWithPassword(
  data: Uint8Array,
  password: string,
  filename: string,
  mimeType = 'application/pdf'
): Promise<EncryptedPayload> {
  if (!password || password.length < 4) {
    throw new Error('Use a password with at least 4 characters.');
  }
  const cryptoApi = globalThis.crypto;
  if (!cryptoApi?.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.');
  }

  const iterations = 120000;
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder();

  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  const key = await cryptoApi.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt']
  );

  const cipherBuffer = await cryptoApi.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    data as BufferSource
  );

  return {
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    cipherB64: bytesToBase64(new Uint8Array(cipherBuffer)),
    iterations,
    filename,
    mimeType,
  };
}

export async function decryptPayloadWithPassword(
  payload: EncryptedPayload,
  password: string
): Promise<Uint8Array> {
  const cryptoApi = globalThis.crypto;
  const salt = base64ToBytes(payload.saltB64);
  const iv = base64ToBytes(payload.ivB64);
  const cipher = base64ToBytes(payload.cipherB64);
  const enc = new TextEncoder();

  const keyMaterial = await cryptoApi.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  const key = await cryptoApi.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: payload.iterations, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  const plainBuffer = await cryptoApi.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    cipher as BufferSource
  );
  return new Uint8Array(plainBuffer);
}

/**
 * Generates a standalone offline HTML viewer containing the AES-256-GCM encrypted file.
 * Decryption happens 100% locally in the recipient's browser via Web Crypto.
 */
export function buildEncryptedHtmlViewer(payload: EncryptedPayload): string {
  const safeName = escapeHtmlText(payload.filename);
  const jsonPayload = JSON.stringify(payload).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Protected Document — ${safeName}</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#090d16;color:#f1f5f9;font-family:system-ui,-apple-system,sans-serif;padding:24px}
  .card{width:100%;max-width:440px;background:#111827;border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:28px;box-shadow:0 20px 60px rgba(0,0,0,.55)}
  h1{font-size:18px;margin:0 0 6px}
  p{font-size:13px;color:#94a3b8;margin:0 0 18px;line-height:1.5}
  input{width:100%;height:42px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:#090d16;color:#f8fafc;padding:0 12px;font-size:14px}
  button{margin-top:12px;width:100%;height:42px;border-radius:10px;border:0;background:#3b82f6;color:#fff;font-size:14px;font-weight:600;cursor:pointer}
  button:hover{background:#60a5fa}
  #err{color:#f87171;font-size:12.5px;margin-top:10px;min-height:18px}
  #viewer{display:none;width:100%;max-width:960px;height:90vh;flex-direction:column;gap:12px}
  #bar{display:flex;align-items:center;justify-content:space-between;background:#111827;padding:10px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.1)}
  #bar a{background:#22c55e;color:#052e16;text-decoration:none;font-size:13px;font-weight:600;padding:7px 14px;border-radius:8px}
  iframe{flex:1;width:100%;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:#fff}
</style>
</head>
<body>
<form class="card" id="lock">
  <h1>Protected File</h1>
  <p><strong>${safeName}</strong> is encrypted locally with AES-256-GCM (PBKDF2-SHA256). Enter the password to unlock offline.</p>
  <input type="password" id="pw" placeholder="Enter password" required autofocus />
  <button type="submit">Unlock Document</button>
  <div id="err"></div>
</form>
<div id="viewer">
  <div id="bar">
    <span>${safeName}</span>
    <a id="dl" download="${safeName}">Download PDF</a>
  </div>
  <iframe id="frame" title="${safeName}"></iframe>
</div>
<script>
const P = ${jsonPayload};
function b64(s){const b=atob(s),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u;}
document.getElementById('lock').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = document.getElementById('err');
  err.textContent = '';
  try {
    const pw = document.getElementById('pw').value;
    const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey({name:'PBKDF2',salt:b64(P.saltB64),iterations:P.iterations,hash:'SHA-256'}, km, {name:'AES-GCM',length:256}, false, ['decrypt']);
    const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:b64(P.ivB64)}, key, b64(P.cipherB64));
    const url = URL.createObjectURL(new Blob([plain], {type: P.mimeType}));
    document.getElementById('lock').style.display = 'none';
    document.getElementById('viewer').style.display = 'flex';
    document.getElementById('dl').href = url;
    document.getElementById('frame').src = url;
  } catch {
    err.textContent = 'Incorrect password or corrupted file.';
  }
});
</script>
</body>
</html>`;
}
