# DropPress

https://droppress.vercel.app

**Drop. Shrink. Send. 100% offline.**

DropPress is a local-first universal file & media dropzone that converts images, merges/splits PDFs, and shrinks video/GIF clips to exact upload limits (Discord 10 MB / 25 MB, Slack, Email) — **entirely inside your browser with zero uploads and zero server costs.**

> **Privacy Guarantee:** Your files never leave your device. Every byte is processed locally via native browser APIs (`Canvas`, `OffscreenCanvas`, `MediaRecorder`, `Web Crypto API`) plus client-side `pdf-lib` and `jszip`.

---

## Screenshots

- `[Dropzone Workspace — placeholder: docs/screenshots/dropzone.png]`
- `[Multi-File Queue & Live Savings — placeholder: docs/screenshots/queue.png]`
- `[Before / After Split Comparison — placeholder: docs/screenshots/compare.png]`
- `[Offline ECDSA Pro Unlock Modal — placeholder: docs/screenshots/pro-modal.png]`

---

## Features

- **Instant 3-second workflow:** Opens directly onto a full-viewport drag-and-drop & paste (`Ctrl+V` / `⌘+V`) zone — no landing page, no login wall, no popups.
- **Image converter & compressor:** PNG, JPEG, WebP, and AVIF (auto-fallback to WebP if unsupported), live quality slider, max-dimension scaling, binary-search target-MB solver, interactive Before/After split compare slider, and JPEG/PNG EXIF metadata inspector + scrubber.
- **PDF toolkit (`pdf-lib`):** Lossless object-stream optimization, multi-PDF merging with drag-and-drop reordering, page-range splitting (`1-3, 5`), burst-all-pages to `.zip`, and document metadata scrubbing.
- **Video shrinker:** Browser-native `MediaRecorder` encoding with real 2-pass target-MB bitrate calculation (audio budget reservation, intelligent resolution/FPS caps, mute toggle, keyframe WebP snapshot export, and cancel support).
- **Keyboard-first & installable PWA:** `Ctrl/⌘ + V` paste, `Ctrl/⌘ + Enter` process, `O` open picker, `P` Pro dialog, `Esc` close. Includes Web App Manifest and offline shell caching service worker.
- **Zero-server Pro licensing:** Offline asymmetric verification via Web Crypto `ECDSA` (`P-256`, `SHA-256`). Only the public verification key is shipped in the client bundle.

---

## Free vs. Pro ($15 One-Time Lifetime)

| Capability | Free Tier | DropPress Pro ($15 lifetime) |
| :--- | :--- | :--- |
| Image conversion (PNG / JPEG / WebP / AVIF) | Single file | Unlimited batch queue |
| Batch `.zip` archive export | — | One-click `.zip` bundling |
| Target upload presets (`Discord 10MB`, `Email 20MB`, `WebP 80%`) | Included | Included + unlimited custom presets |
| Custom exact target-MB cap (images & 2-pass video math) | Fixed presets | Any custom MB target |
| EXIF / GPS / IPTC privacy scrubber | Detect embedded tags | Automatic strip on export |
| PDF merge & reorder | Up to 3 PDFs | Unlimited PDFs + drag reorder |
| PDF split / extract | Page range | Page range + burst all pages to `.zip` |
| Account / subscription / telemetry | None | None — 100% offline key |

**[Unlock DropPress Pro — $15 one-time](#licensing-cli)**

---

## Self-Hosting & Local Development

Requires **Node.js 20+**.

```bash
npm install
npm run dev      # Starts Vite dev server on http://localhost:3000
npm run build    # Produces static production bundle in dist/
npm run preview  # Serves dist/ locally for testing
```

Because DropPress requires zero backend services, you can deploy `dist/` to Cloudflare Pages, GitHub Pages, Netlify, Vercel, or any static host for $0/month.

### Single Portable Windows `.exe` (`DropPress.exe`)

- **On a Windows PC (Node.js 20+):** run `npm run build:exe -- --install` once to build a single standalone `release/DropPress.exe` (no installer required). Subsequent builds only need `npm run build:exe`.
- **Without Windows (GitHub Actions):** push this repo to GitHub and click **Actions → Build Windows .exe → Run workflow** to download `DropPress.exe` from the build artifacts (or push a `v*` tag to attach it to a GitHub Release automatically).

---

## Licensing CLI (`scripts/issue-license.mjs`)

The repository ships **only** the public ECDSA P-256 verification key inside `src/lib/licenseConfig.ts`. The private signing key never enters client code or git history (`keys/` is gitignored).

### 1. Generate a fresh ECDSA P-256 keypair

```bash
node scripts/issue-license.mjs keygen --out keys
```

Copy the printed **public** JWK into `src/lib/licenseConfig.ts`. Keep `keys/private.jwk.json` strictly private (or store it in a serverless environment secret `DROPPRESS_PRIVATE_JWK`).

### 2. Issue a buyer license key

```bash
node scripts/issue-license.mjs issue --email buyer@example.com --order ORD-2026-0042
```

Outputs a portable offline key string:

```text
DROP-PRO-<base64url_payload>.<base64url_signature>
```

### 3. Verify a license key from the CLI

```bash
node scripts/issue-license.mjs verify --license "DROP-PRO-..."
```

---

## Automated Fulfillment (Gumroad / Lemon Squeezy → CLI)

1. Store `keys/private.jwk.json` contents as a secret environment variable named `DROPPRESS_PRIVATE_JWK` in a tiny serverless webhook function (e.g., Cloudflare Worker or Val Town — free tier).
2. Configure a `sale` (Gumroad) or `order_created` (Lemon Squeezy) webhook pointing to your endpoint.
3. Verify the provider webhook signature using their HMAC header.
4. Extract buyer `email` and `order_id`, sign `{ v: 1, tier: "pro", email, orderId, iat }` with `DROPPRESS_PRIVATE_JWK` using IEEE P1363 ECDSA P-256 / SHA-256 (exact same logic as `scripts/issue-license.mjs`).
5. Email the resulting `DROP-PRO-...` string back via your storefront custom fulfillment webhook / transactional email. Users paste it once in **Unlock Pro · $15** and remain unlocked forever offline.

---

## Verification & Tests

Run pure logic unit tests with Node's built-in test runner:

```bash
npx --yes tsx --test src/lib/bitrateMath.test.ts src/lib/exifParser.test.ts src/lib/license.test.ts src/lib/pdfRange.test.ts src/lib/format.test.ts
```

---

## License

MIT License for the core open-source dropzone. Pro license keys unlock commercial batch/privacy power features offline.
