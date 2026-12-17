# Couples, families and groups (14 December 2026)

## Problem
A photograph of two adults and a child came back with only one of them.

## Causes found
1. **Prompts.** Every scene spoke of "the person" (pose, clothing, identity), which
   outweighed the single sentence asking to keep everyone.
2. **Camera crop (not yet changed).** `capturePhoto()` in
   `src/services/cameraService.js` keeps the middle 2:3 of the camera frame. From a
   landscape 1920 x 1080 camera that is 720 x 1080, **37.5% of the width**, so
   people at the sides are never sent to the AI. The live preview shows the same
   crop. A portrait 1080 x 1920 frame loses nothing at the sides.

## How the prompts handle groups
All ten are built as `PEOPLE` + scene + `RULES` in `backend/app/prompts.py`:

- `PEOPLE` (first, so it carries weight): count the people, keep exactly that
  number, keep each identity, keep families and their interactions, keep natural
  positions, and change every person's clothing.
- Each scene: "everyone" instead of "the person", with a group pose and, where the
  original pose only suits one, a single-person version.
- `RULES`: individual, couple or group composition by count; wider framing with
  nobody cropped; the animal behind the whole group and over no face.

The model receives no head count: it is asked to count from the photograph.

## Tests
`backend/tests/test_api.py` sends photos with one to four coloured figures, in
landscape and portrait, through all ten templates with a fake provider. It checks
that the whole image arrives uncropped with the right prompt, and that no prompt
is worded for one person. The frontend test `keeps the middle 2:3` records the
camera crop.

## Not proven
A fake provider cannot see people. Whether Seedream keeps everyone, and how well
each face holds up, needs paid test portraits of one, two, three and four people.
Faces get smaller as groups grow, and the output stays 1K (836 x 1254), so likeness
is likely to be weaker for larger groups.
