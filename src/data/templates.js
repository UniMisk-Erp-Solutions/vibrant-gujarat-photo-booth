import { PHOTOS } from './photos.js';

// The twenty wildlife experiences, in display order. Names, places and descriptions
// live in src/localization under `templates.<id>`; the AI prompts are in
// backend/app/prompts.py under the same IDs.
//
// `credit` is shown with each photograph, as its licence requires. To change a
// template's photo, change its entry in photos.js and its focus here.
const fromPhoto = ({ image, thumb, author, license }, focus) => ({
  image,
  // The gallery cards use the small copy; the preview uses the full photograph
  thumb,
  focus,
  credit: { author, license },
});

export const TEMPLATES = [
  { id: 'asiaticLion', ...fromPhoto(PHOTOS.lion, '50% 40%') },
  { id: 'indianLeopard', ...fromPhoto(PHOTOS.indianLeopard, '45% 40%') },
  { id: 'wildAss', ...fromPhoto(PHOTOS.wildAss, '56% 40%') },
  { id: 'blackbuck', ...fromPhoto(PHOTOS.blackbuck, '49% 40%') },
  { id: 'flamingo', ...fromPhoto(PHOTOS.flamingo, '50% 40%') },
  { id: 'crocodile', ...fromPhoto(PHOTOS.crocodile, '26% 40%') },
  { id: 'desertFox', ...fromPhoto(PHOTOS.desertFox, '50% 10%') },
  { id: 'bustard', ...fromPhoto(PHOTOS.bustard, '55% 40%') },
  { id: 'chinkara', ...fromPhoto(PHOTOS.chinkara, '50% 15%') },
  { id: 'slothBear', ...fromPhoto(PHOTOS.slothBear, '50% 20%') },
  { id: 'indianWolf', ...fromPhoto(PHOTOS.indianWolf, '50% 40%') },
  { id: 'stripedHyena', ...fromPhoto(PHOTOS.stripedHyena, '50% 40%') },
  { id: 'nilgai', ...fromPhoto(PHOTOS.nilgai, '50% 40%') },
  { id: 'fourHornedAntelope', ...fromPhoto(PHOTOS.fourHornedAntelope, '50% 40%') },
  { id: 'pangolin', ...fromPhoto(PHOTOS.pangolin, '12% 50%') },
  { id: 'jungleCat', ...fromPhoto(PHOTOS.jungleCat, '78% 45%') },
  { id: 'goldenJackal', ...fromPhoto(PHOTOS.goldenJackal, '24% 50%') },
  { id: 'skimmer', ...fromPhoto(PHOTOS.skimmer, '28% 50%') },
  { id: 'dalmatianPelican', ...fromPhoto(PHOTOS.dalmatianPelican, '48% 58%') },
  { id: 'sarusCrane', ...fromPhoto(PHOTOS.sarusCrane, '48% 50%') },
];
