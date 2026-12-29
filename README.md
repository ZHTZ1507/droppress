# DropPress

**Drop. Shrink. Enhance. 100% offline.**

**[Launch Live Web App (Free Public Beta) →]([https://vercel.app](https://droppress-uxuh-hrpfvstnq-zhtz1507.vercel.app/))**

DropPress is an all-in-one, local-first browser studio that removes image backgrounds, shrinks videos to exact upload limits, edits PDFs, and saves your processed files inside an offline IndexedDB vault—**with zero server uploads and zero tracking.**

> **Open Public Beta:** All Pro studio tools are currently unlocked and 100% free to use while we gather feedback.

---

## Core Studio Tools

- **AI Background Remover & Image Studio:** Neural client-side cutout engine with edge feathering, shrink/expand choke, manual restore/erase brush, WebP/AVIF/PNG conversion, and EXIF/GPS metadata scrubbing.
- **Exact Target-MB Video Shrinker:** Compress videos locally to fit Discord (10 MB), WhatsApp (16 MB), or Email (25 MB) limits with trimming and caption overlays.
- **PDF Workbench:** Merge, split, rotate, reorder, and watermark PDFs locally in client memory.
- **In-App File Explorer (Local Vault):** Automatically saves your uploaded and enhanced files in browser IndexedDB for instant playback, comparison, and batch `.zip` downloads.
- **Built-In Daily Utilities:** Layered photo & graphic canvas, notes/Kanban tracker, code formatter & auto-repair, math/currency tools, `Ctrl+K` command palette, multi-theme glow engine, and automatic language detection.

---

## Quick Start (Local Development)

Requires **Node.js 20+**.

```bash
npm install --legacy-peer-deps
npm run dev      # Starts local server on http://localhost:3000
npm run build    # Builds static bundle into dist/
```

---

## License

MIT License. Repository: [github.com/ZHTZ1507/droppress](https://github.com/ZHTZ1507/droppress)
