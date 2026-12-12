# Localization

## Purpose
All visible text in English, Gujarati and Hindi.

## Implementation
- Messages: `src/localization/en.js`, `gu.js`, `hi.js`.
- Languages and default (`en`): `languages.js`.
- `LanguageProvider.jsx` supplies `t('section.key')` and sets `<html lang>`. A
  missing key falls back to English, then to the key itself.
- `LanguageSelector` sits at the foot of every screen.
- Finish and the inactivity timeout return the language to English.

## Add text
Add the same key to all three message files, then call `t('section.key')`.

## Open item
The Gujarati and Hindi wording has not been checked by a native speaker.
