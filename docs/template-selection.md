# Template selection and preview

## Purpose
The visitor picks one of twenty Gujarat wildlife experiences before being
photographed. See [wildlife templates](wildlife-templates.md) for the list.

## Implementation
- **Data:** `src/data/templates.js` lists the twenty templates in display order.
  Names, locations and descriptions are translation keys `templates.<id>`.
- **Selection:** `TemplateSelectionPage` with `TemplateGrid` and `TemplateCard`.
  All twenty cards are in a grid, two across, scrolled up and down by finger or wheel.
  Tapping a card selects it; "Continue" stays at the bottom. A faded lower edge
  shows there is more below. Coming back from the preview, the chosen card is in
  view. On narrow screens (cards under 240 px) the number and description are
  hidden, leaving the name, location and photo credit. This replaced the swipe
  carousel.
- **Preview:** `TemplatePreviewPage` shows the artwork large, labelled "Sample
  photo" in the badge, a list asking how many people will be in the photo
  ([people count](people-count.md)), and "Use This Template", which works once a
  number is chosen.
- **State:** `templateIndex` in `useKioskNavigation`; reset at the end of a visit.

## Photographs
Every template shows a licensed photograph with its credit; see
[wildlife templates](wildlife-templates.md).

## Change a template's photo
Add a WebP file to `src/assets/images`, register it with its author and licence
in `src/data/photos.js`, add the source to `CREDITS.md`, and set `focus` in
`templates.js`.

## Next step in the journey
"Use This Template" discards any earlier photo and opens the camera. The chosen
template id is stored with the photo and later sent to processing.
