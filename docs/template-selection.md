# Template selection and preview

## Purpose
The visitor picks one of ten Gujarat themes before being photographed.

## Implementation
- **Data:** `src/data/templates.js` lists the ten templates in display order.
  Names and descriptions are translation keys `templates.<id>`.
- **Selection:** `TemplateSelectionPage` with `TemplateCarousel` (native
  scroll-snap swiping; the card resting in the middle is selected) and
  `TemplateCard`. Arrow buttons and a position counter are also provided.
- **Preview:** `TemplatePreviewPage` shows the artwork large, labelled "Sample
  artwork", with "Use This Template".
- **State:** `templateIndex` in `useKioskNavigation`; reset at the end of a visit.

## Artwork
Three templates reuse the licensed photographs (with credit). The other seven use
original placeholder SVGs in `src/assets/templates`.

## Replace a placeholder with a real photo
Import the file in `templates.js` and set that template's `image`, `focus` and
`credit`. Use WebP in `src/assets/images` or `src/assets/templates`: Git ignores
image files elsewhere so visitor photographs cannot be committed.

## Next step in the journey
"Use This Template" discards any earlier photo and opens the camera. The chosen
template id is stored with the photo and later sent to processing.
