import { EVENT_CONFIG } from './eventConfig.js';
import { PHOTOS } from './photos.js';

// The three ways a visit can go. `id` is what the application stores; names and
// descriptions live in src/localization under `experience.<id>`. The photographs
// are ones the gallery already credits (see src/assets/images/CREDITS.md).
//
// The wildlife-template-variations folder holds one prompt per animal for each of
// these ids (01-single-person, 02-duo, 03-family). Nothing reads it yet.
const fromPhoto = ({ image, author, license }, focus) => ({
  image,
  focus,
  credit: { author, license },
});

// How many people each experience means. A family is asked: its choices are the
// numbers from FAMILY_MIN to the booth's maximum. Mirrors backend/app/variations.py.
const FIXED_PEOPLE = { single: 1, duo: 2 };
export const FAMILY_MIN = 2;

export const fixedPeople = (experience) => FIXED_PEOPLE[experience] ?? null;

export function isValidPeople(experience, people) {
  const fixed = fixedPeople(experience);
  if (fixed !== null) return people === fixed;
  return experience === 'family' && Number.isInteger(people) && people >= FAMILY_MIN && people <= EVENT_CONFIG.maxPeople;
}

export const EXPERIENCES = [
  { id: 'single', ...fromPhoto(PHOTOS.lion, '50% 24%') },
  { id: 'duo', ...fromPhoto(PHOTOS.wildAss, '56% 45%') },
  { id: 'family', ...fromPhoto(PHOTOS.flamingo, '50% 74%') },
];
