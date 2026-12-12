import { PHOTOS } from './photos.js';

// Welcome-screen photographs, shown in this order. `focus` is the CSS
// object-position that keeps the subject in view.
export const SCENES = [
  { id: 'rann', ...PHOTOS.rann, focus: '35% 85%' },
  { id: 'lion', ...PHOTOS.lion, focus: '50% 40%' },
  { id: 'temple', ...PHOTOS.temple, focus: '50% 50%' },
];

export const SCENE_DURATION_MS = 7000;
