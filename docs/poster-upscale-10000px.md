# Poster upscale to 10,000 px

## Purpose
Two Nal Sarovar background posters (flamingo sky and bird-photo grid) were supplied as 1254x2000 and 1359x2000 WebP files and needed a 10,000 px version for large-format use.

## Implementation
- Tool: Python + Pillow, Lanczos resampling, saved as lossless PNG.
- Rule: the long (height) side is scaled to exactly 10,000 px; width scales proportionally, so aspect ratio is unchanged.
- Outputs in `exports/`:
  - `nal-sarovar-flamingo-poster-10000px.png` - 6270 x 10000
  - `nal-sarovar-birds-poster-10000px.png` - 6795 x 10000

## Notes
- This is a 5x resample, not new detail. Sharpness is that of the ~2000 px source; use an AI upscaler for real detail.
- Not wired into the app; files are standalone deliverables.
