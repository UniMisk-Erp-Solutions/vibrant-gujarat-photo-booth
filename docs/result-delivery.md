# Result, QR download and print

## Purpose
Show the finished portrait and offer ways to take it home.

## Implementation
- `ResultPage`: the portrait with "Download via QR", "Print Photo", "Finish". A
  placeholder result is labelled "Sample result".
- `PhotoFrame`: shows the whole photo, portrait or landscape, without cropping.
- `DownloadPage`: an empty QR placeholder and a "not available yet" message. No
  code is drawn.
- `PrintPage`: previews a 4 × 6 inch sheet. The print button only reports that
  printing is unavailable.
- Going back to the photo and continuing returns to the same result without
  processing it again.
- "Finish" ends the visit and clears all visitor data.

## Image size
Portraits are 1K 2:3 PNGs (836 x 1254 px) and are never upscaled. Filling a
4 x 6 inch print, that is about 209 dots per inch, below the usual 300.

## Still to build
- Upload of the result and a real HTTPS link from the backend, then a QR code.
- Printer connection.
- Register any download link with `onSessionEnd` so it is cleared.
