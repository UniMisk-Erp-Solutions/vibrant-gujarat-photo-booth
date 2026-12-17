import { useCallback, useState } from 'react';
import { fixedPeople, isValidPeople } from '../data/experiences.js';
import { TEMPLATES } from '../data/templates.js';
import {
  createSessionObjectUrl,
  endSession,
  releaseSessionObjectUrl,
} from '../services/sessionResources.js';
import { SCREENS } from './screens.js';

// The kiosk serves one visitor at a time and has no URLs, so the current screen
// and the chosen template are plain state.
export function useKioskNavigation() {
  const [screen, setScreen] = useState(SCREENS.welcome);
  const [templateIndex, setTemplateIndex] = useState(0);
  // 'single', 'duo' or 'family'; null until chosen. Kept for the whole visit.
  const [experience, setExperience] = useState(null);
  // How many people will be in the photo: fixed by Single and Duo, chosen for a
  // Family, and null until then
  const [people, setPeopleState] = useState(null);

  // Choosing the same experience again keeps a family's count; a different one
  // starts again, so Single can never keep a count of 3
  const chooseExperience = useCallback(
    (next) => {
      if (next === experience) return;
      setExperience(next);
      setPeopleState(fixedPeople(next));
    },
    [experience],
  );

  const setPeople = useCallback(
    (count) => {
      if (isValidPeople(experience, count)) setPeopleState(count);
    },
    [experience],
  );
  // The visitor's photo, held in memory only: { blob, url, width, height, templateId }
  const [photo, setPhoto] = useState(null);

  // The transformed image for that photo: { blob, url, templateId, isPlaceholder }
  const [result, setResult] = useState(null);

  const saveResult = useCallback((next) => {
    setResult({ ...next, url: createSessionObjectUrl(next.blob) });
  }, []);

  const savePhoto = useCallback(
    ({ blob, width, height }) => {
      const url = createSessionObjectUrl(blob);
      setPhoto({ blob, url, width, height, templateId: TEMPLATES[templateIndex].id });
    },
    [templateIndex],
  );

  const discardPhoto = useCallback(() => {
    if (photo) releaseSessionObjectUrl(photo.url);
    setPhoto(null);
    // A result belongs to its photo and goes with it
    if (result) releaseSessionObjectUrl(result.url);
    setResult(null);
  }, [photo, result]);

  // Returning to the welcome screen ends the visit: nothing from it is kept for
  // the next visitor. State added for later phases should be cleared here.
  const restart = useCallback(() => {
    endSession();
    setTemplateIndex(0);
    setExperience(null);
    setPeopleState(null);
    setPhoto(null);
    setResult(null);
    setScreen(SCREENS.welcome);
  }, []);

  return {
    screen,
    goTo: setScreen,
    restart,
    templateIndex,
    selectTemplate: setTemplateIndex,
    template: TEMPLATES[templateIndex],
    experience,
    chooseExperience,
    people,
    setPeople,
    photo,
    savePhoto,
    discardPhoto,
    result,
    saveResult,
  };
}
