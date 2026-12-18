// The animals, the experiences and the 60 prompts. The prompts are the plain text files in
// wildlife-template-variations/; build.mjs checks every one and embeds them in
// prompts.generated.js, so editing a file and rebuilding is all that is needed.
// Visitors never send prompt text: the app names an animal and an experience.
import { PROMPTS } from './prompts.generated.js';

export const MAX_PEOPLE = 8; // maxPeople in src/data/eventConfig.js
export const MIN_FAMILY = 2;
export const TEMPLATE_IDS = new Set(Object.keys(PROMPTS).map((key) => key.split('/')[0]));

// Experience -> fixed number of people, or null for a family
const EXPERIENCES = { single: 1, duo: 2, family: null };
export const isExperience = (name) => Object.hasOwn(EXPERIENCES, name);

/** The number of people to use, or null if this combination is not allowed. */
export function peopleAllowed(experience, people) {
  const fixed = EXPERIENCES[experience];
  if (fixed !== null) return people === null || people === fixed ? fixed : null;
  return people !== null && people >= MIN_FAMILY && people <= MAX_PEOPLE ? people : null;
}

export function statedCount(people) {
  const who = people === 1 ? '1 person is' : `${people} people are`;
  return (
    `STATED NUMBER OF PEOPLE: the visitor says ${who} in this photograph. ` +
    'Find everyone, including children and anyone at an edge or partly ' +
    `hidden, and show exactly ${people} in the result. Never add someone ` +
    'who is not in the photograph to reach this number.\n'
  );
}

/** The prompt for this animal and experience; a family also gets its count. No fallback. */
export function buildPrompt(templateId, experience, people) {
  const text = PROMPTS[`${templateId}/${experience}`];
  if (text === undefined) throw new Error('no prompt for this animal and experience');
  return experience === 'family' ? statedCount(people) + text : text;
}
