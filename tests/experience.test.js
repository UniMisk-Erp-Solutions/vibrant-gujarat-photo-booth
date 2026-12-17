import { describe, expect, it } from 'vitest';
import { EXPERIENCES, fixedPeople, isValidPeople } from '../src/data/experiences.js';
import en from '../src/localization/en.js';
import gu from '../src/localization/gu.js';
import hi from '../src/localization/hi.js';
import { SCREENS } from '../src/navigation/screens.js';

describe('single / duo / family screen', () => {
  it('offers the three experiences in order, each with a photograph and its credit', () => {
    expect(EXPERIENCES.map((e) => e.id)).toEqual(['single', 'duo', 'family']);
    for (const e of EXPERIENCES) {
      expect(e.image).toBeTruthy();
      expect(e.credit.author).toBeTruthy();
      expect(e.credit.license).toBeTruthy();
    }
  });

  it.each([['English', en], ['Gujarati', gu], ['Hindi', hi]])('has every word in %s', (_, words) => {
    expect(words.experience.title).toBeTruthy();
    expect(words.experience.subtitle).toBeTruthy();
    for (const { id } of EXPERIENCES) {
      expect(words.experience[id].name).toBeTruthy();
      expect(words.experience[id].description).toBeTruthy();
    }
  });

  it('uses the wording that was asked for in English', () => {
    expect(en.experience.title).toBe('Who is joining the adventure?');
    expect(en.experience.subtitle).toBe('Choose your experience to create a special memory of Gujarat.');
    expect(en.experience.single.description).toBe('A special wildlife portrait just for you.');
    expect(en.experience.duo.description).toBe('A memorable wildlife experience for two.');
    expect(en.experience.family.description).toBe('Bring everyone together for a family memory.');
  });

  it('fixes the number of people for Single and Duo and asks only a family', () => {
    expect(fixedPeople('single')).toBe(1);
    expect(fixedPeople('duo')).toBe(2);
    expect(fixedPeople('family')).toBeNull();
  });

  it.each([
    ['single', 1, true],
    ['single', 2, false],
    ['single', 3, false],
    ['single', null, false],
    ['duo', 2, true],
    ['duo', 1, false],
    ['duo', 3, false],
    ['family', 1, false],
    ['family', 2, true],
    ['family', 5, true],
    ['family', 8, true],
    ['family', 9, false],
    ['family', null, false],
    ['family', 2.5, false],
    [null, 1, false],
    ['group', 3, false],
  ])('%s with %s people is allowed: %s', (experience, people, allowed) => {
    expect(isValidPeople(experience, people)).toBe(allowed);
  });

  it('is its own screen', () => {
    expect(SCREENS.experience).toBe('experience');
  });
});
