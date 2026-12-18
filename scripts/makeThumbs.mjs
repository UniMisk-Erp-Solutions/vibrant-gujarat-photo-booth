// Small copies of the wildlife photographs for the gallery cards: node scripts/makeThumbs.mjs
// A card is about 370 px wide (740 px on a 2x screen). The full photographs (up to 1920 px)
// are kept for the big preview. Decoding twenty full-size photographs at once is what makes
// the gallery slow and memory-hungry on a weak tablet.
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const FROM = fileURLToPath(new URL('../src/assets/images/', import.meta.url));
const TO = join(FROM, 'thumbs');
const WIDTH = 720;

mkdirSync(TO, { recursive: true });
let before = 0;
let after = 0;
for (const name of readdirSync(FROM).filter((file) => file.endsWith('.webp'))) {
  const source = join(FROM, name);
  const { width } = await sharp(source).metadata();
  const small = await sharp(source)
    .resize({ width: Math.min(WIDTH, width), withoutEnlargement: true })
    .webp({ quality: 72, effort: 6 })
    .toFile(join(TO, name));
  before += statSync(source).size;
  after += small.size;
}
console.log(`thumbnails made: ${Math.round(before / 1024)} KB -> ${Math.round(after / 1024)} KB`);
