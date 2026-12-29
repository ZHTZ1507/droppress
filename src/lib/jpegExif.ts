/**
 * Inserts a minimal, valid APP1 EXIF segment (with Camera Make/Model and GPS IFD tag 0x8825)
 * right after the JPEG SOI marker (0xFF 0xD8).
 *
 * This allows the locally generated sample photo to demonstrate real client-side
 * EXIF & GPS metadata detection and one-click privacy scrubbing with zero external files.
 */
export function injectSimulatedExifIntoJpeg(jpegBytes: Uint8Array): Uint8Array {
  // Verify JPEG SOI marker
  if (jpegBytes.length < 4 || jpegBytes[0] !== 0xff || jpegBytes[1] !== 0xd8) {
    return jpegBytes;
  }

  // Little-endian TIFF header inside EXIF APP1 payload:
  // "Exif\0\0" (6 bytes)
  // "II" (0x49 0x49) + 0x002A + IFD0 offset 0x00000008 (8 bytes)
  // IFD0 count = 3 entries:
  //   0x010F (Make)   ASCII -> "DropPress\0" (10 bytes)
  //   0x0110 (Model)  ASCII -> "DP-X1 Pro\0" (10 bytes)
  //   0x8825 (GPSIFD) LONG  -> pointer inside payload
  const makeStr = 'DropPress\0';
  const modelStr = 'DP-X1 Pro\0';

  const headerSize = 6 + 8; // "Exif\0\0" + TIFF header
  const ifd0Offset = 8; // from TIFF start
  const ifd0Size = 2 + 3 * 12 + 4; // count + 3 entries + nextIFD(0)
  const makeOffset = ifd0Offset + ifd0Size;
  const modelOffset = makeOffset + makeStr.length;
  const gpsIfdOffset = modelOffset + modelStr.length;
  // GPS IFD: count(1) + 0x0002 (GPSLatitude placeholder) + nextIFD(0)
  const gpsIfdSize = 2 + 12 + 4;
  const tiffSize = gpsIfdOffset + gpsIfdSize;
  const payloadSize = 6 + tiffSize;
  const segmentLen = 2 + payloadSize; // APP1 length field includes itself (2 bytes)

  const app1 = new Uint8Array(2 + segmentLen);
  const view = new DataView(app1.buffer);
  let p = 0;

  // APP1 marker + length
  app1[p++] = 0xff;
  app1[p++] = 0xe1;
  view.setUint16(p, segmentLen, false);
  p += 2;

  // "Exif\0\0"
  const exifSig = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
  for (const b of exifSig) app1[p++] = b;

  const tiffStart = p;
  // TIFF Little-Endian header: "II", 42, IFD0 offset (8)
  app1[p++] = 0x49;
  app1[p++] = 0x49;
  view.setUint16(p, 0x002a, true);
  p += 2;
  view.setUint32(p, ifd0Offset, true);
  p += 4;

  // IFD0: 3 entries
  view.setUint16(p, 3, true);
  p += 2;

  // Entry 1: Make (0x010F), ASCII (2), count = makeStr.length, offset = makeOffset
  view.setUint16(p, 0x010f, true);
  view.setUint16(p + 2, 2, true);
  view.setUint32(p + 4, makeStr.length, true);
  view.setUint32(p + 8, makeOffset, true);
  p += 12;

  // Entry 2: Model (0x0110), ASCII (2), count = modelStr.length, offset = modelOffset
  view.setUint16(p, 0x0110, true);
  view.setUint16(p + 2, 2, true);
  view.setUint32(p + 4, modelStr.length, true);
  view.setUint32(p + 8, modelOffset, true);
  p += 12;

  // Entry 3: GPSInfoIFDPointer (0x8825), LONG (4), count = 1, offset = gpsIfdOffset
  view.setUint16(p, 0x8825, true);
  view.setUint16(p + 2, 4, true);
  view.setUint32(p + 4, 1, true);
  view.setUint32(p + 8, gpsIfdOffset, true);
  p += 12;

  // Next IFD pointer = 0
  view.setUint32(p, 0, true);
  p += 4;

  // Write Make string
  for (let i = 0; i < makeStr.length; i++) {
    app1[tiffStart + makeOffset + i] = makeStr.charCodeAt(i);
  }
  // Write Model string
  for (let i = 0; i < modelStr.length; i++) {
    app1[tiffStart + modelOffset + i] = modelStr.charCodeAt(i);
  }
  // Write minimal GPS IFD
  view.setUint16(tiffStart + gpsIfdOffset, 1, true);
  view.setUint16(tiffStart + gpsIfdOffset + 2, 0x0002, true); // GPSLatitude tag
  view.setUint16(tiffStart + gpsIfdOffset + 4, 5, true); // RATIONAL
  view.setUint32(tiffStart + gpsIfdOffset + 6, 3, true);
  view.setUint32(tiffStart + gpsIfdOffset + 10, 0, true);
  view.setUint32(tiffStart + gpsIfdOffset + 14, 0, true);

  // Sanity guard: headerSize used for clarity
  void headerSize;

  // Assemble: SOI (2 bytes) + APP1 + rest of JPEG
  const out = new Uint8Array(jpegBytes.length + app1.length);
  out[0] = jpegBytes[0];
  out[1] = jpegBytes[1];
  out.set(app1, 2);
  out.set(jpegBytes.subarray(2), 2 + app1.length);
  return out;
}
