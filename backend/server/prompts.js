// What is added to a family's prompt. The prompts themselves are the 60 text files
// read by variations.js; none is written in code.
export const MAX_PEOPLE = 8; // maxPeople in src/data/eventConfig.js

export function statedCount(people) {
  const who = people === 1 ? '1 person is' : `${people} people are`;
  return (
    `STATED NUMBER OF PEOPLE: the visitor says ${who} in this photograph. ` +
    'Find everyone, including children and anyone at an edge or partly ' +
    `hidden, and show exactly ${people} in the result. Never add someone ` +
    'who is not in the photograph to reach this number.\n'
  );
}

/**
 * The prompt file for this animal and experience; a family also gets its count.
 * A single or duo prompt already fixes the number of people. There is no fallback:
 * an animal or experience without a file is an error.
 */
export function buildPrompt(prompts, templateId, experience, people) {
  const text = prompts.get(`${templateId}/${experience}`);
  if (text === undefined) throw new Error('no prompt for this animal and experience');
  return experience === 'family' ? statedCount(people) + text : text;
}
