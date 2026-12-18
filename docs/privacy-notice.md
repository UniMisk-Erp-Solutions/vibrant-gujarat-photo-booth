# Visitor privacy notice

## Purpose
Tell visitors that an external AI provider processes their photograph, before
it is sent.

## Implementation
- `src/components/PrivacyNotice.jsx` and `.css`.
- Template preview (before the camera): the photo will be processed by an
  external AI provider.
- The former photo review screen (with the Continue / Back wording, `privacy.consent`) was
  removed: the photo now goes straight from the camera to the AI. The template preview notice
  is the only notice before the photo is taken; `privacy.consent` is no longer shown.
- Text: `privacy.preview` (and the unused `privacy.consent`) in all three languages.

In demo mode the notice instead says the photo is not sent to any AI provider
(`privacy.demo`).

## Open items
- The organisers should approve the wording, including how it applies to
  children.
- The Gujarati and Hindi text needs a native-speaker check.
- Pressing Continue is the only consent; no record of it is kept.
- The notice does not yet mention that a portrait with a QR link is stored until
  the link expires; the organisers should decide the wording.
