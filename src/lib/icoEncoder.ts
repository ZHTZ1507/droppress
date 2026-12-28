/**
 * Pure binary encoder wrapping a PNG image into a valid Windows/Favicon `.ico` container.
 */
export function wrapPngAsIco(pngBytes: Uint8Array, size: number): Uint8Array<ArrayBuffer> {
  const safeSize = Math.min(256, Math.max(16, Math.round(size)));
  const iconDimByte = safeSize >= 256 ? 0 : safeSize;

  // ICONDIR (6 bytes) + ICONDIRENTRY (16 bytes) + PNG payload
  const out = new Uint8Array(22 + pngBytes.byteLength);
  const view = new DataView(out.buffer);

  // ICONDIR
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // image type: 1 = icon
  view.setUint16(4, 1, true); // count: 1 image

  // ICONDIRENTRY
  view.setUint8(6, iconDimByte); // width (0 means 256)
  view.setUint8(7, iconDimByte); // height (0 means 256)
  view.setUint8(8, 0); // palette colors
  view.setUint8(9, 0); // reserved
  view.setUint16(10, 1, true); // color planes
  view.setUint16(12, 32, true); // bits per pixel
  view.setUint32(14, pngBytes.byteLength, true); // image size
  view.setUint32(18, 22, true); // offset to image data

  out.set(pngBytes, 22);
  return out;
}

export async function convertImageFileToIco(file: File, targetSize = 128): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const dim = Math.min(256, Math.max(16, targetSize));
    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to initialize canvas for ICO export.');
    // Preserve aspect ratio centered inside square icon
    const scale = Math.min(dim / bitmap.width, dim / bitmap.height);
    const drawW = bitmap.width * scale;
    const drawH = bitmap.height * scale;
    ctx.drawImage(bitmap, (dim - drawW) / 2, (dim - drawH) / 2, drawW, drawH);

    const pngBlob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
    if (!pngBlob) throw new Error('Could not encode PNG layer for ICO.');
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    const icoBytes = wrapPngAsIco(pngBytes, dim);
    return new Blob([icoBytes], { type: 'image/x-icon' });
  } finally {
    bitmap.close();
  }
}
