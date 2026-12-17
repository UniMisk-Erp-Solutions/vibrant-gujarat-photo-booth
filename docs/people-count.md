# Number of people

## Purpose

Groups were coming back with people missing. After choosing a template, the
visitor now says how many people will be in the photo, and the AI is told that
number.

## What the visitor sees

The template preview screen has the question "How many people will be in the
photo?" with a list from 1 to 8, in English, Gujarati and Hindi. "Use This
Template" stays greyed out until a number is chosen, so nobody is described as
one person by default. The choice is cleared when the visit ends.

## How it works

1. `useKioskNavigation` holds `people` for the visit.
2. `aiClient` sends it as the `X-People-Count` header, beside the template ID.
3. The backend accepts only `1` to `8` (`MAX_PEOPLE`); anything else is refused
   with `422 bad_people_count`. No text from the browser reaches the prompt. The
   header is optional, so a tablet still running the previous version works.
4. `build_prompt(template_id, people)` adds "STATED NUMBER OF PEOPLE" after the
   shared PEOPLE block. It also says never to add someone who is not in the
   photograph to reach the number.
5. The number is part of the duplicate-request fingerprint.

The limit is set twice: `maxPeople` in `src/data/eventConfig.js` and
`MAX_PEOPLE` in `backend/app/prompts.py`. Change both together.

## Limits

- It cannot bring back a person the camera did not capture. The camera keeps
  only the middle 2:3 of each frame (see [multi-person.md](multi-person.md)).
  If the number is higher than the people in the photo, the model may still
  invent a face despite the instruction.
- Whether Seedream follows the number is untested. Only real generations can
  show it.

## Tests

Backend tests cover every allowed number reaching the prompt and invalid values
being refused; a frontend test covers the header. A headless browser run with a
fake provider checked the disabled button, the prompt for 1 and 3 people, the
reset for the next visitor, and the layout at 800x1280, 360x740 and 1920x1080.
