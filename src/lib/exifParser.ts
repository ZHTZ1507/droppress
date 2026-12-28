import type { MetadataReport } from './types';

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  if (offset + length > bytes.length) return '';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

/**
 * Pure binary parser inspecting JPEG APP1/APP13/COM markers and PNG
 * eXIf/tEXt/iTXt/zTXt chunks to detect embedded privacy metadata before scrubbing.
 */
export function inspectBinaryMetadata(bytes: Uint8Array, mimeType: string): MetadataReport {
  const segments: string[] = [];
  let estimatedBytes = 0;

  const isJpeg =
    mimeType === 'image/jpeg' ||
    (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8);

  const isPng =
    mimeType === 'image/png' ||
    (bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47);

  if (isJpeg) {
    let offset = 2;
    while (offset + 4 <= bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }
      const marker = bytes[offset + 1];
      // Start of Scan (SOS) or End of Image (EOI) — header metadata is done
      if (marker === 0xda || marker === 0xd9) break;
      // Standalone markers without length
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2;
        continue;
      }
      if (offset + 4 > bytes.length) break;
      const segLength = (bytes[offset + 2] << 8) | bytes[offset + 3];
      if (segLength < 2 || offset + 2 + segLength > bytes.length) break;

      const payloadStart = offset + 4;
      if (marker === 0xe1) {
        const sig = readAscii(bytes, payloadStart, 6);
        if (sig.startsWith('Exif')) {
          if (!segments.includes('EXIF / Camera')) segments.push('EXIF / Camera');
          // Quick check for GPS marker tag sequence (0x8825) inside APP1
          const segEnd = offset + 2 + segLength;
          for (let j = payloadStart + 6; j < segEnd - 1; j++) {
            if (
              (bytes[j] === 0x88 && bytes[j + 1] === 0x25) ||
              (bytes[j] === 0x25 && bytes[j + 1] === 0x88)
            ) {
              if (!segments.includes('GPS Tag')) segments.push('GPS Tag');
              break;
            }
          }
          estimatedBytes += segLength + 2;
        } else {
          const xmp = readAscii(bytes, payloadStart, 29);
          if (xmp.includes('ns.adobe.com/xap')) {
            if (!segments.includes('XMP')) segments.push('XMP');
            estimatedBytes += segLength + 2;
          }
        }
      } else if (marker === 0xed) {
        if (!segments.includes('IPTC / Photoshop')) segments.push('IPTC / Photoshop');
        estimatedBytes += segLength + 2;
      } else if (marker === 0xfe) {
        if (!segments.includes('Comment')) segments.push('Comment');
        estimatedBytes += segLength + 2;
      } else if (marker === 0xe2) {
        const icc = readAscii(bytes, payloadStart, 11);
        if (icc === 'ICC_PROFILE') {
          if (!segments.includes('ICC Profile')) segments.push('ICC Profile');
          estimatedBytes += segLength + 2;
        }
      }

      offset += 2 + segLength;
    }
  } else if (isPng) {
    let offset = 8;
    while (offset + 12 <= bytes.length) {
      const length =
        ((bytes[offset] << 24) >>> 0) +
        (bytes[offset + 1] << 16) +
        (bytes[offset + 2] << 8) +
        bytes[offset + 3];
      const chunkType = readAscii(bytes, offset + 4, 4);
      if (chunkType === 'IEND' || offset + 12 + length > bytes.length) break;

      if (chunkType === 'eXIf') {
        if (!segments.includes('EXIF')) segments.push('EXIF');
        estimatedBytes += length + 12;
      } else if (chunkType === 'tEXt' || chunkType === 'iTXt' || chunkType === 'zTXt') {
        if (!segments.includes('Text Metadata')) segments.push('Text Metadata');
        estimatedBytes += length + 12;
      } else if (chunkType === 'iCCP') {
        if (!segments.includes('ICC Profile')) segments.push('ICC Profile');
        estimatedBytes += length + 12;
      }

      offset += 12 + length;
    }
  }

  return {
    hasMetadata: segments.length > 0,
    segments,
    estimatedBytes,
  };
}

export async function inspectFileMetadata(file: File): Promise<MetadataReport> {
  if (!file.type.includes('jpeg') && !file.type.includes('png') && !/\.(jpe?g|png)$/i.test(file.name)) {
    return { hasMetadata: false, segments: [], estimatedBytes: 0 };
  }
  try {
    // Reading first 512 KB captures all EXIF/IPTC/XMP/PNG header metadata cleanly
    const slice = file.slice(0, 512 * 1024);
    const buffer = await slice.arrayBuffer();
    return inspectBinaryMetadata(new Uint8Array(buffer), file.type);
  } catch {
    return { hasMetadata: false, segments: [], estimatedBytes: 0 };
  }
}
