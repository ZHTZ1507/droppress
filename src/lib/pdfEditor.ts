import type { PDFDocument } from 'pdf-lib';
import { swapExtension } from './format';
import type { ProcessedOutput } from './types';

export interface PdfPageItem {
  id: string;
  originalIndex: number; // 0-based page index in original document
  rotation: number; // 0, 90, 180, 270
  width: number;
  height: number;
}

export interface PdfAnnotationOptions {
  text: string;
  pageNumber: number; // 1-based, 0 = all pages
  x: number;
  y: number;
  fontSize: number;
  colorHex: string;
}

export interface PdfWatermarkOptions {
  text: string;
  opacity: number; // 0.05 - 0.6
  fontSize: number;
  angle: number;
}

export interface PdfStampOptions {
  imageDataUrl: string;
  pageNumber: number; // 1-based, 0 = all pages
  x: number;
  y: number;
  width: number;
}

function parseHexColor(hex: string, rgbFn: typeof import('pdf-lib').rgb) {
  const clean = hex.replace('#', '').padEnd(6, '0').slice(0, 6);
  const r = (parseInt(clean.slice(0, 2), 16) || 0) / 255;
  const g = (parseInt(clean.slice(2, 4), 16) || 0) / 255;
  const b = (parseInt(clean.slice(4, 6), 16) || 0) / 255;
  return rgbFn(r, g, b);
}

export async function inspectPdfPages(file: File): Promise<PdfPageItem[]> {
  const { PDFDocument: PdfDoc } = await import('pdf-lib');
  const bytes = await file.arrayBuffer();
  const doc = await PdfDoc.load(bytes, { ignoreEncryption: true });
  return doc.getPages().map((page, idx) => {
    const { width, height } = page.getSize();
    return {
      id: `pg-${idx}-${Date.now()}`,
      originalIndex: idx,
      rotation: page.getRotation().angle % 360,
      width: Math.round(width),
      height: Math.round(height),
    };
  });
}

export async function buildEditedPdf(
  file: File,
  pages: PdfPageItem[],
  options: {
    watermark?: PdfWatermarkOptions | null;
    annotation?: PdfAnnotationOptions | null;
    stamp?: PdfStampOptions | null;
    flatten?: boolean;
  }
): Promise<ProcessedOutput> {
  if (pages.length === 0) {
    throw new Error('Keep at least 1 page before exporting the PDF.');
  }

  const started = performance.now();
  const { PDFDocument: PdfDoc, StandardFonts, degrees, rgb } = await import('pdf-lib');
  const srcBytes = await file.arrayBuffer();
  const srcDoc = await PdfDoc.load(srcBytes, { ignoreEncryption: true });
  const outDoc = await PdfDoc.create();

  const indices = pages.map((p) => p.originalIndex);
  const copiedPages = await outDoc.copyPages(srcDoc, indices);

  const font = await outDoc.embedFont(StandardFonts.HelveticaBold);

  let embeddedStamp: Awaited<ReturnType<PDFDocument['embedPng']>> | null = null;
  if (options.stamp?.imageDataUrl) {
    const res = await fetch(options.stamp.imageDataUrl);
    const stampBytes = new Uint8Array(await res.arrayBuffer());
    if (options.stamp.imageDataUrl.includes('image/jpeg')) {
      embeddedStamp = await outDoc.embedJpg(stampBytes);
    } else {
      embeddedStamp = await outDoc.embedPng(stampBytes);
    }
  }

  copiedPages.forEach((page, outIdx) => {
    const spec = pages[outIdx];
    page.setRotation(degrees(((spec.rotation % 360) + 360) % 360));
    const { width, height } = page.getSize();

    // Watermark
    if (options.watermark?.text.trim()) {
      const wm = options.watermark;
      const textWidth = font.widthOfTextAtSize(wm.text, wm.fontSize);
      page.drawText(wm.text, {
        x: Math.max(24, (width - textWidth * Math.cos((wm.angle * Math.PI) / 180)) / 2),
        y: height / 2 - wm.fontSize / 2,
        size: wm.fontSize,
        font,
        color: rgb(0.45, 0.5, 0.58),
        opacity: Math.max(0.05, Math.min(0.8, wm.opacity)),
        rotate: degrees(wm.angle),
      });
    }

    // Text annotation
    if (options.annotation?.text.trim()) {
      const ann = options.annotation;
      const matchPage = ann.pageNumber === 0 || ann.pageNumber === outIdx + 1;
      if (matchPage) {
        page.drawText(ann.text, {
          x: Math.max(10, Math.min(width - 20, ann.x)),
          y: Math.max(10, Math.min(height - 16, height - ann.y)),
          size: ann.fontSize,
          font,
          color: parseHexColor(ann.colorHex, rgb),
        });
      }
    }

    // Signature / Image stamp
    if (embeddedStamp && options.stamp) {
      const st = options.stamp;
      const matchPage = st.pageNumber === 0 || st.pageNumber === outIdx + 1;
      if (matchPage) {
        const aspect = embeddedStamp.height / Math.max(1, embeddedStamp.width);
        const drawW = Math.min(width - 20, Math.max(24, st.width));
        const drawH = drawW * aspect;
        page.drawImage(embeddedStamp, {
          x: Math.max(10, Math.min(width - drawW, st.x)),
          y: Math.max(10, Math.min(height - drawH, height - st.y - drawH)),
          width: drawW,
          height: drawH,
        });
      }
    }

    outDoc.addPage(page);
  });

  if (options.flatten) {
    try {
      outDoc.getForm().flatten();
    } catch {
      // Document may not contain AcroForm fields
    }
    outDoc.setTitle('');
    outDoc.setAuthor('');
    outDoc.setSubject('');
    outDoc.setProducer('DropPress');
    outDoc.setCreator('DropPress');
  }

  const saved = await outDoc.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(saved)], { type: 'application/pdf' });

  return {
    blob,
    url: URL.createObjectURL(blob),
    filename: swapExtension(file.name, 'pdf', '-edited'),
    mimeType: 'application/pdf',
    size: blob.size,
    note: `Saved ${pages.length} page${pages.length === 1 ? '' : 's'}${options.watermark?.text ? ' · watermarked' : ''}${options.stamp ? ' · stamped' : ''}${options.flatten ? ' · flattened' : ''}.`,
    durationMs: Math.round(performance.now() - started),
  };
}
