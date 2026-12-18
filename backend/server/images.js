// Checks and cleans photographs in memory. Nothing here writes to disk.
import sharp from 'sharp';

import * as output from './output.js';

export const MIN_SIDE = 256;
export const MAX_PIXELS = 40_000_000;
export const SEND_LONG_EDGE = 2048;
const ACCEPTED_FORMATS = ['png', 'jpeg'];

// The message is safe to show and to log: it never includes image data
export class InvalidImage extends Error {}
// A generated file that is not a 1k 2:3 PNG
export class WrongOutput extends Error {}

async function open(data) {
  try {
    const image = sharp(data, { limitInputPixels: MAX_PIXELS, failOn: 'error', sequentialRead: true });
    const meta = await image.metadata();
    if (!ACCEPTED_FORMATS.includes(meta.format)) throw new InvalidImage('not a readable PNG or JPEG image');
    // The size comes from the header, before any pixels are decoded
    if (meta.width * meta.height > MAX_PIXELS) throw new InvalidImage('image is too large');
    return { image, meta };
  } catch (error) {
    if (error instanceof InvalidImage) throw error;
    throw new InvalidImage('not a readable PNG or JPEG image');
  }
}

/** Upright, at most 2048 px, JPEG, with no metadata. */
export async function preparePhoto(data) {
  const { image, meta } = await open(data);
  if (Math.min(meta.width, meta.height) < MIN_SIDE) throw new InvalidImage('image is too small');
  try {
    return await image
      .rotate() // upright, from the camera's orientation tag
      .removeAlpha()
      .toColourspace('srgb')
      .resize(SEND_LONG_EDGE, SEND_LONG_EDGE, { fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' })
      .jpeg({ quality: 92 }) // sharp writes no metadata unless asked
      .toBuffer();
  } catch {
    throw new InvalidImage('not a readable PNG or JPEG image');
  }
}

/** Confirms a generated file is a 1k 2:3 PNG. It is never resized here. */
export async function checkResult(data) {
  let meta;
  try {
    ({ meta } = await open(data));
  } catch {
    throw new WrongOutput('unreadable');
  }
  if (meta.format !== 'png') throw new WrongOutput('not_png');
  if (Math.max(meta.width, meta.height) > output.MAX_LONG_EDGE || meta.width * meta.height > output.MAX_PIXELS) {
    throw new WrongOutput('too_large');
  }
  if (Math.abs(meta.width / meta.height - 2 / 3) > 0.01) throw new WrongOutput('wrong_ratio');
  return [data, output.MEDIA_TYPE];
}

/**
 * A tinted, framed 2:3 PNG cut from the photo, standing in for the AI.
 * Cropped from the centre, at most 836 x 1254, and never enlarged.
 */
export async function mockResult(photo) {
  const { image, meta } = await open(photo);
  const unit = Math.floor(Math.min(meta.width / 2, meta.height / 3, output.WIDTH / 2));
  const cropWidth = Math.min(meta.width, Math.floor((meta.height * 2) / 3));
  const cropHeight = Math.min(meta.height, Math.floor((cropWidth * 3) / 2));
  const left = Math.floor((meta.width - cropWidth) / 2);
  const top = Math.floor((meta.height - cropHeight) / 2);
  const width = unit * 2;
  const height = unit * 3;
  const edge = Math.max(4, Math.round(Math.min(width, height) * 0.035));
  const frame = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      `<rect x="${edge / 2}" y="${edge / 2}" width="${width - edge}" height="${height - edge}" fill="none" stroke="#244a3b" stroke-width="${edge}"/></svg>`,
  );
  const tint = await sharp({ create: { width, height, channels: 4, background: { r: 0xb9, g: 0x65, b: 0x45, alpha: 0.18 } } })
    .png()
    .toBuffer();
  return image
    .rotate()
    .removeAlpha()
    .extract({ left, top, width: cropWidth, height: cropHeight })
    .resize(width, height, { kernel: 'lanczos3' })
    .composite([{ input: tint }, { input: frame }])
    .png()
    .toBuffer();
}
