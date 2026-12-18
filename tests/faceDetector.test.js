import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import cascade from '../src/services/faceCascade.json';
import { createFaceDetector } from '../src/services/faceDetector.js';
import { FIRST_PRESENCE, HITS_NEEDED, MISSES_ALLOWED, nextPresence } from '../src/services/faceCheck.js';
import { FRAME } from '../src/services/faceFrame.js';
import en from '../src/localization/en.js';
import gu from '../src/localization/gu.js';
import hi from '../src/localization/hi.js';

const detect = createFaceDetector(cascade, FRAME.width, FRAME.height);

// A camera-shaped frame (800x1200) with the picture placed in it, then reduced the
// way the camera screen reduces it: small and grey
async function frameWith(picture, { share, offsetX = 0, offsetY = 0 }) {
  const width = 800;
  const height = 1200;
  const size = Math.round(width * share);
  const face = await sharp(picture).resize(size, size).png().toBuffer();
  const frame = await sharp({ create: { width, height, channels: 3, background: '#556677' } })
    .composite([
      {
        input: face,
        left: Math.round((width - size) / 2 + offsetX * width),
        top: Math.round((height - size) / 2 + offsetY * height),
      },
    ])
    .png()
    .toBuffer();
  return grey(frame);
}

async function grey(image) {
  const { data } = await sharp(image)
    .resize(FRAME.width, FRAME.height, { fit: 'fill' })
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return new Uint8Array(data);
}

const face = readFileSync(new URL('./fixtures/face.jpg', import.meta.url));

describe('face detector', () => {
  it.each([
    ['close to the camera', { share: 0.6 }],
    ['at arm\u2019s length', { share: 0.4 }],
    ['a little further away', { share: 0.3 }],
    ['off to one side', { share: 0.45, offsetX: -0.15 }],
  ])('sees a face %s', async (_, placement) => {
    expect(detect(await frameWith(face, placement)).length).toBeGreaterThan(0);
  });

  it('does not see a face that is too far away to be the visitor', async () => {
    expect(detect(await frameWith(face, { share: 0.1, offsetY: 0.2 }))).toEqual([]);
  });

  it('sees no face in an empty scene or in noise', async () => {
    const wall = await sharp({ create: { width: 800, height: 1200, channels: 3, background: '#778899' } })
      .png()
      .toBuffer();
    const noise = await sharp({
      create: { width: 800, height: 1200, channels: 3, noise: { type: 'gaussian', mean: 128, sigma: 40 } },
    })
      .png()
      .toBuffer();
    expect(detect(await grey(wall))).toEqual([]);
    expect(detect(await grey(noise))).toEqual([]);
  });
});

describe('steady "face is there" signal', () => {
  const feed = (results) => results.reduce(nextPresence, FIRST_PRESENCE);

  it('needs the face twice in a row before it counts', () => {
    expect(HITS_NEEDED).toBe(2);
    expect(feed([true]).present).toBe(false);
    expect(feed([true, true]).present).toBe(true);
    expect(feed([true, false, true]).present).toBe(false);
  });

  it('loses the face only after three misses in a row', () => {
    expect(MISSES_ALLOWED).toBe(3);
    const seen = feed([true, true]);
    expect(feed([true, true, false, false]).present).toBe(true);
    expect(feed([true, true, false, false, true]).present).toBe(true);
    expect(feed([true, true, false, false, false]).present).toBe(false);
    expect(seen.present).toBe(true);
  });
});

describe('no-face message', () => {
  it.each([
    ['English', en],
    ['Gujarati', gu],
    ['Hindi', hi],
  ])('is in %s', (_, words) => {
    expect(words.camera.noFace.title).toBeTruthy();
    expect(words.camera.noFace.text).toBeTruthy();
  });
});
