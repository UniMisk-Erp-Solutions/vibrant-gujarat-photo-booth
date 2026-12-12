import forestExplorer from '../assets/templates/forest-explorer.svg';
import festivalOfKites from '../assets/templates/festival-of-kites.svg';
import garbaGlamour from '../assets/templates/garba-glamour.svg';
import royalGujarat from '../assets/templates/royal-gujarat.svg';
import saputaraEscape from '../assets/templates/saputara-escape.svg';
import tribalHeritage from '../assets/templates/tribal-heritage.svg';
import unityIcon from '../assets/templates/unity-icon.svg';
import { PHOTOS } from './photos.js';

// The ten transformations, in display order. Names and descriptions live in
// src/localization under `templates.<id>`.
//
// `credit` is set for licensed photographs and null for our own placeholder
// artwork. To give a template a real photo, change its image and credit here.
const fromPhoto = ({ image, author, license }, focus) => ({
  image,
  focus,
  credit: { author, license },
});

const fromArtwork = (image) => ({ image, focus: '50% 40%', credit: null });

export const TEMPLATES = [
  { id: 'kingOfGir', ...fromPhoto(PHOTOS.lion, '50% 40%') },
  { id: 'rannRoyalty', ...fromPhoto(PHOTOS.rann, '30% 80%') },
  { id: 'garbaGlamour', ...fromArtwork(garbaGlamour) },
  { id: 'royalGujarat', ...fromArtwork(royalGujarat) },
  { id: 'unityIcon', ...fromArtwork(unityIcon) },
  { id: 'saputaraEscape', ...fromArtwork(saputaraEscape) },
  { id: 'tribalHeritage', ...fromArtwork(tribalHeritage) },
  { id: 'heritageLegacy', ...fromPhoto(PHOTOS.temple, '50% 50%') },
  { id: 'forestExplorer', ...fromArtwork(forestExplorer) },
  { id: 'festivalOfKites', ...fromArtwork(festivalOfKites) },
];
