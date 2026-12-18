# Smooth performance on weak tablets

## Purpose
The booth felt laggy on the tablets. This lists what was heavy and what was changed,
without changing how any screen looks.

## What was heavy
- The gallery drew its 20 cards from the full photographs (up to 1920 px wide, 660 KB each,
  about 6.2 MB in all). The tablet had to decode and keep them all in memory (the WebView
  logged "tile memory limits exceeded").
- Two CSS masks (`mask-image`) sat on moving content: the scrolling gallery list and the
  home slideshow. A mask on a scrolling or fading picture is redrawn on every frame.
- The photo reveal on the processing screen animated `clip-path`, which also repaints the
  whole photo on every frame.

## What changed
1. **Gallery thumbnails.** `scripts/makeThumbs.mjs` writes 720 px-wide copies of every wildlife
   photograph to `src/assets/images/thumbs/` (6.2 MB -> 1.2 MB in total). `src/data/photos.js`
   gives each photo a `thumb`; `templates.js` passes it on and `TemplateCard.jsx` uses
   `thumb ?? image`. The preview page and the home slideshow still use the full photographs.
   Run `node scripts/makeThumbs.mjs` again after adding or replacing a photograph.
2. **No masks on moving content.**
   - Gallery: the fading edge is now a plain gradient strip over the list, placed just above
     the "Selected / Continue" bar (`.selection__action::before`).
   - Home slideshow: the mask was dropped; the existing bottom shade already blends it
     into the page colour. Slides also use `decoding="async"`.
3. **Processing reveal uses transform only.** The coloured copy sits in a clipped window
   (`.processing__sweep`) that slides up while the picture inside slides down by the same
   amount, so the picture stays still and is uncovered from the bottom, as before. Only
   `transform` changes, which the graphics chip handles without repainting.

All the other animations (button shine, rangoli turn, light sweep, screen fades) already
animate only `transform` or `opacity`.

## Checks
Browser: the gallery loads 720 px thumbnails and shows the fading edge; the processing
reveal still uncovers the colour photo from the bottom. All tests and the build pass.
Smoothness on a real tablet depends on the device; see also [flutter-kiosk-app.md](flutter-kiosk-app.md).
