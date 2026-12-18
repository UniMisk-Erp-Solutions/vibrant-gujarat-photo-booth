// Checks and cleans photographs in memory. Nothing here writes anywhere.
//
// Supabase Edge Functions cannot run the native image library the Node backend used, so
// this reads the file headers itself and passes the photograph on unchanged apart from
// dropping its metadata (EXIF, GPS, text chunks). The kiosk already sends an upright
// 2:3 PNG, so no resizing or re-encoding is needed, and the visitor's pixels are never
// re-compressed.
import * as output from './output.js';

export const MIN_SIDE = 256;
export const MAX_PIXELS = 40_000_000;
export const MAX_LONG_EDGE_SENT = 4096;

// The message is safe to show and to log: it never includes image data
export class InvalidImage extends Error {}
// A generated file that is not a 1k 2:3 PNG
export class WrongOutput extends Error {}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const u32 = (b, at) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const u16 = (b, at) => (b[at] << 8) | b[at + 1];
const tag = (b, at) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);

function parsePng(bytes) {
  if (!PNG_SIGNATURE.every((v, i) => bytes[i] === v)) return null;
  const chunks = [];
  let at = 8;
  let width = 0;
  let height = 0;
  let ended = false;
  while (at + 12 <= bytes.length) {
    const length = u32(bytes, at);
    const type = tag(bytes, at + 4);
    const end = at + 12 + length;
    if (end > bytes.length) throw new InvalidImage('not a readable PNG or JPEG image');
    if (type === 'IHDR') [width, height] = [u32(bytes, at + 8), u32(bytes, at + 12)];
    chunks.push({ type, start: at, end });
    at = end;
    if (type === 'IEND') {
      ended = true;
      break;
    }
  }
  if (!ended || chunks[0]?.type !== 'IHDR' || !width || !height) throw new InvalidImage('not a readable PNG or JPEG image');
  return { format: 'png', width, height, chunks };
}

// The EXIF orientation of a JPEG, 1 when there is none
function exifOrientation(bytes, start, end) {
  if (tag(bytes, start) !== 'Exif') return 1;
  const tiff = start + 6;
  const little = bytes[tiff] === 0x49;
  const read16 = (at) => (little ? bytes[at] | (bytes[at + 1] << 8) : u16(bytes, at));
  const read32 = (at) => (little ? (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0 : u32(bytes, at));
  const entries = tiff + read32(tiff + 4);
  if (entries + 2 > end) return 1;
  const count = read16(entries);
  for (let i = 0; i < count; i++) {
    const entry = entries + 2 + i * 12;
    if (entry + 12 > end) break;
    if (read16(entry) === 0x0112) return read16(entry + 8);
  }
  return 1;
}

function parseJpeg(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const drop = [];
  let at = 2;
  let size = null;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) throw new InvalidImage('not a readable PNG or JPEG image');
    const marker = bytes[at + 1];
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) break; // the picture data starts
    const length = u16(bytes, at + 2);
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) throw new InvalidImage('not a readable PNG or JPEG image');
    const sof = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (sof) size = { height: u16(bytes, at + 5), width: u16(bytes, at + 7) };
    if (marker === 0xe1 && exifOrientation(bytes, at + 4, end) !== 1) throw new InvalidImage('rotated photograph');
    // EXIF/XMP, Photoshop data and comments hold location and other details
    if (marker === 0xe1 || marker === 0xed || marker === 0xfe) drop.push([at, end]);
    at = end;
  }
  if (!size?.width || !size?.height) throw new InvalidImage('not a readable PNG or JPEG image');
  return { format: 'jpeg', ...size, drop };
}

function inspect(bytes) {
  const found = parsePng(bytes) ?? parseJpeg(bytes);
  if (!found) throw new InvalidImage('not a readable PNG or JPEG image');
  return found;
}

/** The photograph without its metadata: { bytes, mediaType }. Throws InvalidImage. */
export function preparePhoto(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  const info = inspect(bytes);
  if (info.width * info.height > MAX_PIXELS) throw new InvalidImage('image is too large');
  if (Math.max(info.width, info.height) > MAX_LONG_EDGE_SENT) throw new InvalidImage('image is too large');
  if (Math.min(info.width, info.height) < MIN_SIDE) throw new InvalidImage('image is too small');

  const parts = [];
  if (info.format === 'png') {
    const keep = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND']);
    parts.push(bytes.subarray(0, 8));
    for (const chunk of info.chunks) if (keep.has(chunk.type)) parts.push(bytes.subarray(chunk.start, chunk.end));
  } else {
    let from = 0;
    for (const [start, end] of info.drop) {
      parts.push(bytes.subarray(from, start));
      from = end;
    }
    parts.push(bytes.subarray(from));
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return { bytes: out, mediaType: info.format === 'png' ? 'image/png' : 'image/jpeg' };
}

/** Confirms a generated file is a 1k 2:3 PNG. It is never changed here. */
export function checkResult(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let info;
  try {
    info = inspect(bytes);
  } catch {
    throw new WrongOutput('unreadable');
  }
  if (info.format !== 'png') throw new WrongOutput('not_png');
  if (Math.max(info.width, info.height) > output.MAX_LONG_EDGE || info.width * info.height > output.MAX_PIXELS) throw new WrongOutput('too_large');
  if (Math.abs(info.width / info.height - 2 / 3) > 0.01) throw new WrongOutput('wrong_ratio');
  return [bytes, output.MEDIA_TYPE];
}
