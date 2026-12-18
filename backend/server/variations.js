// The 60 prompts: 20 animals, each for one person, two people and a family.
//
// They are plain text files kept outside the code, in
// wildlife-template-variations/<NN-animal>/<01-single-person|02-duo|03-family>/prompt.txt,
// so the people running the booth can read and edit them. Visitors never send prompt
// text: the browser names an animal and an experience, and the server picks the file.
//
// Every file is checked when the server starts. A missing, empty or unsuitable one
// stops the server with a list of the problems, and no other prompt is ever
// substituted for it, because a wrong prompt would be paid for.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { MAX_PEOPLE } from './prompts.js';

// Template ID -> its folder. Kept in the order of src/data/templates.js.
export const ANIMAL_FOLDERS = {
  asiaticLion: '01-asiatic-lion',
  indianLeopard: '02-indian-leopard',
  wildAss: '03-indian-wild-ass',
  blackbuck: '04-blackbuck',
  flamingo: '05-greater-flamingo',
  crocodile: '06-marsh-crocodile',
  desertFox: '07-indian-desert-fox',
  bustard: '08-great-indian-bustard',
  chinkara: '09-chinkara',
  slothBear: '10-sloth-bear',
  indianWolf: '11-indian-wolf',
  stripedHyena: '12-striped-hyena',
  nilgai: '13-nilgai',
  fourHornedAntelope: '14-four-horned-antelope',
  pangolin: '15-indian-pangolin',
  jungleCat: '16-jungle-cat',
  goldenJackal: '17-indian-golden-jackal',
  skimmer: '18-indian-skimmer',
  dalmatianPelican: '19-dalmatian-pelican',
  sarusCrane: '20-sarus-crane',
};
export const TEMPLATE_IDS = new Set(Object.keys(ANIMAL_FOLDERS));

// Experience -> [folder, fixed number of people or null, word its prompt must contain]
export const EXPERIENCES = {
  single: ['01-single-person', 1, 'ONE'],
  duo: ['02-duo', 2, 'TWO'],
  family: ['03-family', null, 'FAMILY'],
};
export const isExperience = (name) => Object.hasOwn(EXPERIENCES, name);

export const MIN_FAMILY = 2;
export const MIN_LENGTH = 800;
export const MAX_LENGTH = 6000;

export class VariationError extends Error {}

/** The number of people to use, or null if this combination is not allowed. */
export function peopleAllowed(experience, people) {
  const fixed = EXPERIENCES[experience][1];
  if (fixed !== null) return people === null || people === fixed ? fixed : null;
  return people !== null && people >= MIN_FAMILY && people <= MAX_PEOPLE ? people : null;
}

/** Map of "templateId/experience" -> prompt text. Throws, listing every problem. */
export function load(root) {
  const prompts = new Map();
  const problems = [];
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (const [templateId, animal] of Object.entries(ANIMAL_FOLDERS)) {
    for (const [experience, [folder, , marker]] of Object.entries(EXPERIENCES)) {
      const label = `${animal}/${folder}`;
      let text;
      try {
        text = decoder.decode(readFileSync(join(root, animal, folder, 'prompt.txt'))).replace(/^﻿/, '').replaceAll('\r\n', '\n').trim();
      } catch (error) {
        problems.push(
          error instanceof TypeError ? `${label}: prompt.txt is not UTF-8 text` : `${label}: prompt.txt is missing`,
        );
        continue;
      }
      if (text.length < MIN_LENGTH || text.length > MAX_LENGTH) {
        problems.push(`${label}: ${text.length} characters, expected ${MIN_LENGTH} to ${MAX_LENGTH}`);
      } else if (!text.includes('2:3')) {
        problems.push(`${label}: does not ask for a 2:3 photograph`);
      } else if (!text.includes(marker)) {
        problems.push(`${label}: does not say ${marker}, so it is not the ${experience} prompt`);
      } else {
        prompts.set(`${templateId}/${experience}`, text);
      }
    }
  }
  if (problems.length) {
    const total = Object.keys(ANIMAL_FOLDERS).length * Object.keys(EXPERIENCES).length;
    throw new VariationError(`${problems.length} of ${total} prompt files cannot be used (folder: ${root}):\n  ${problems.join('\n  ')}`);
  }
  return prompts;
}
