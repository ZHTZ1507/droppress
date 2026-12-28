# DropPress — Product & Growth Blueprint

## 1. Identity & Positioning
- **Name:** DropPress
- **Tagline:** "Local-first file & media dropzone. Shrink images, merge PDFs, and hit upload limits offline."
- **Psychological Daily Trigger:** The *"upload limit wall"* — the universal, frustrating moment a user tries to drop a screenshot, clip, or multi-file PDF into Discord (`10 MB` / `25 MB`), Slack, GitHub PRs, or email and gets rejected. Because DropPress opens instantly onto the dropzone with zero landing page and accepts `Ctrl+V` directly, users install it as a PWA or pin it as their first tab for 3-second resolution.

## 2. Ethical Open-Core Pricing Matrix ($15 Lifetime)
- **Why Free is genuinely useful:** Single-file image conversion, standard Discord/Email presets, clipboard paste, basic PDF merging (up to 3 files), and standard video target presets solve 80% of casual one-off tasks—earning bookmarks, word-of-mouth shares, and GitHub stars.
- **Why $15 Lifetime converts without subscription fatigue:** Utility buyers despise paying $7/month for a compressor they use 4 times a week. At $15 one-time (the price of lunch), power users immediately upgrade the moment they hit a real workflow multiplier:
  - Dragging 15 screenshots and wanting **one-click `.zip` export**
  - Sending sensitive documents/photos and wanting **automatic EXIF/GPS & PDF metadata scrubbing**
  - Compressing a long clip to an **exact custom MB target** (2-pass bitrate math)
  - Merging **4+ PDFs with drag-and-drop page reordering** or bursting pages into a `.zip`
  - Saving **custom team/blog presets** locally
- **Zero Marginal Cost Advantage:** Every Pro sale is ~95% gross margin (minus storefront payment processing fees). No GPU bills, no S3 bandwidth, no auth database, no support tickets about "why did my file fail to upload."

## 3. Gumroad / Lemon Squeezy Webhook-to-CLI Fulfillment Flow
1. **Generate keys once offline:** `node scripts/issue-license.mjs keygen --out keys`.
2. **Ship only the public key:** Embed `keys/public.jwk.json` into `src/lib/licenseConfig.ts`. Keep `keys/private.jwk.json` gitignored and out of the browser bundle.
3. **Create a $15 digital product** on Lemon Squeezy or Gumroad with custom license fulfillment enabled (or webhook URL).
4. **Add a 30-line webhook handler** (Cloudflare Worker / Deno / Node) with `DROPPRESS_PRIVATE_JWK` stored as a secret env var:
   - Verify HMAC webhook signature from Gumroad/Lemon Squeezy.
   - Sign `{ v: 1, tier: "pro", email, orderId, iat }` with IEEE P1363 ECDSA P-256 / SHA-256 (matching `scripts/issue-license.mjs`).
   - Return or email the `DROP-PRO-<base64url_payload>.<base64url_signature>` string.
5. **Manual fallback / enterprise invoices:** Run `node scripts/issue-license.mjs issue --email buyer@company.com --order INV-101` directly from your terminal.
6. **Zero-friction buyer activation:** Buyer pastes key once into `Unlock Pro · $15` → browser validates cryptographically via `window.crypto.subtle.verify()` → persists in `localStorage` forever, even offline.
