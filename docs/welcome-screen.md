# Welcome screen

## Purpose
The attract screen: it draws visitors in and starts a visit.

## Implementation
- `src/pages/WelcomePage.jsx` shows the title, tagline, scene name, photo credit
  and "Start Your Experience".
- `src/components/HeroSlideshow.jsx` cross-fades three photographs every 7 s
  (`src/data/scenes.js`): Rann of Kutch, Asiatic lion, Modhera Sun Temple. Only
  opacity and transform animate. Rotation stops when the device asks for reduced
  motion.
- The entrance animation replays when the language changes.
- Starting calls `enterKioskMode()` and opens template selection.

## Credits and licences
The photographs are CC BY-SA from Wikimedia Commons. The screen must keep showing
author and licence; see `src/assets/images/CREDITS.md`.

## History
An earlier Garba background photograph was removed on request.
