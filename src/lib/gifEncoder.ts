/**
 * Pure zero-dependency GIF89a animated encoder running 100% locally in browser/Node.
 * Uses a fast 6-6-6 RGB web-safe/uniform 216-color palette + grayscale ramp (256 entries)
 * paired with classic LZW compression so any video clip converts into a real animated .gif.
 */

export interface GifFrameInput {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  /** Frame delay in milliseconds (e.g. 100ms = 10fps). */
  delayMs: number;
}

const PALETTE_SIZE = 256;

function buildUniformPalette(): Uint8Array {
  const pal = new Uint8Array(PALETTE_SIZE * 3);
  let idx = 0;
  // 6×6×6 color cube = 216 rich RGB entries
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        pal[idx++] = Math.round((r / 5) * 255);
        pal[idx++] = Math.round((g / 5) * 255);
        pal[idx++] = Math.round((b / 5) * 255);
      }
    }
  }
  // Remaining 40 slots: smooth grayscale ramp
  for (let i = 0; i < 40; i++) {
    const v = Math.round((i / 39) * 255);
    pal[idx++] = v;
    pal[idx++] = v;
    pal[idx++] = v;
  }
  return pal;
}

const SHARED_PALETTE = buildUniformPalette();

/**
 * Quantizes RGBA pixels to our 256-entry palette using fast direct math + light ordered dithering.
 */
export function quantizeRgbaToPalette(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): Uint8Array {
  const total = width * height;
  const indices = new Uint8Array(total);
  const bayer = [
    -12, 4, -8, 8,
    12, -4, 16, 0,
    -6, 10, -10, 6,
    14, -2, 10, -14,
  ];

  for (let y = 0; y < height; y++) {
    const row = y * width;
    const by = (y & 3) * 4;
    for (let x = 0; x < width; x++) {
      const p = row + x;
      const o = p * 4;
      const d = bayer[by + (x & 3)];
      const r = Math.max(0, Math.min(255, rgba[o] + d));
      const g = Math.max(0, Math.min(255, rgba[o + 1] + d));
      const b = Math.max(0, Math.min(255, rgba[o + 2] + d));
      const ri = Math.min(5, Math.round((r / 255) * 5));
      const gi = Math.min(5, Math.round((g / 255) * 5));
      const bi = Math.min(5, Math.round((b / 255) * 5));
      indices[p] = ri * 36 + gi * 6 + bi;
    }
  }
  return indices;
}

/**
 * Encodes a stream of 8-bit palette indices into GIF LZW sub-blocks.
 */
export function lzwEncodeGif(indices: Uint8Array, minCodeSize = 8): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  const maxDictSize = 4096;

  // Dictionary stored as Int32Array flat hash table for speed
  const tableSize = 8192;
  const dictKeys = new Int32Array(tableSize);
  const dictVals = new Int16Array(tableSize);
  dictKeys.fill(-1);

  const resetDict = () => {
    dictKeys.fill(-1);
    nextCode = eoiCode + 1;
    codeSize = minCodeSize + 1;
  };

  const outBytes: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;

  const emitCode = (code: number) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      outBytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  emitCode(clearCode);

  if (indices.length > 0) {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      let slot = ((key * 2654435761) >>> 0) & (tableSize - 1);
      let found = -1;
      while (dictKeys[slot] !== -1) {
        if (dictKeys[slot] === key) {
          found = dictVals[slot];
          break;
        }
        slot = (slot + 1) & (tableSize - 1);
      }

      if (found !== -1) {
        prefix = found;
      } else {
        emitCode(prefix);
        if (nextCode < maxDictSize) {
          dictKeys[slot] = key;
          dictVals[slot] = nextCode;
          nextCode++;
          if (nextCode > 1 << codeSize && codeSize < 12) {
            codeSize++;
          }
        } else {
          emitCode(clearCode);
          resetDict();
        }
        prefix = k;
      }
    }
    emitCode(prefix);
  }

  emitCode(eoiCode);
  if (bitCount > 0) {
    outBytes.push(bitBuf & 0xff);
  }

  // Wrap in GIF sub-blocks (max 255 bytes each) + zero terminator
  const packed: number[] = [minCodeSize];
  let offset = 0;
  while (offset < outBytes.length) {
    const chunkLen = Math.min(255, outBytes.length - offset);
    packed.push(chunkLen);
    for (let i = 0; i < chunkLen; i++) {
      packed.push(outBytes[offset + i]);
    }
    offset += chunkLen;
  }
  packed.push(0); // block terminator
  return new Uint8Array(packed);
}

function writeU16LE(out: number[], value: number): void {
  const v = Math.max(0, Math.min(65535, Math.round(value)));
  out.push(v & 0xff, (v >> 8) & 0xff);
}

/**
 * Encodes one or more RGBA frames into a compliant looping GIF89a Uint8Array.
 */
export function encodeAnimatedGif(frames: GifFrameInput[]): Uint8Array {
  if (frames.length === 0) {
    throw new Error('At least one frame is required to encode a GIF.');
  }
  const width = Math.max(1, frames[0].width);
  const height = Math.max(1, frames[0].height);
  const out: number[] = [];

  // Header: "GIF89a"
  out.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);

  // Logical Screen Descriptor
  writeU16LE(out, width);
  writeU16LE(out, height);
  // Global Color Table Flag (1) | Color Res (111) | Sort (0) | GCT Size (111 -> 256)
  out.push(0xf7, 0x00, 0x00);

  // Global Color Table (768 bytes)
  for (let i = 0; i < SHARED_PALETTE.length; i++) {
    out.push(SHARED_PALETTE[i]);
  }

  // NETSCAPE 2.0 Application Extension for infinite looping
  out.push(0x21, 0xff, 0x0b);
  const appId = 'NETSCAPE2.0';
  for (let i = 0; i < appId.length; i++) out.push(appId.charCodeAt(i));
  out.push(0x03, 0x01, 0x00, 0x00, 0x00); // loop forever

  for (const frame of frames) {
    const delayCs = Math.max(2, Math.round(frame.delayMs / 10));
    // Graphic Control Extension
    out.push(0x21, 0xf9, 0x04, 0x00);
    writeU16LE(out, delayCs);
    out.push(0x00, 0x00);

    // Image Descriptor
    out.push(0x2c);
    writeU16LE(out, 0);
    writeU16LE(out, 0);
    writeU16LE(out, width);
    writeU16LE(out, height);
    out.push(0x00); // no local color table

    const indices = quantizeRgbaToPalette(frame.rgba, width, height);
    const lzw = lzwEncodeGif(indices, 8);
    for (let i = 0; i < lzw.length; i++) out.push(lzw[i]);
  }

  // GIF Trailer
  out.push(0x3b);
  return new Uint8Array(out);
}
