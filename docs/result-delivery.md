# Result, QR download and print

## Purpose
Show the finished portrait and offer ways to take it home.

## Implementation
- `ResultPage`: the portrait with "Download via QR", "Print Photo", "Finish". A
  sample is titled "Demo Preview" and labelled "Demo sample - not AI".
- A visit has one AI portrait. Going back, or choosing another template, returns
  to it. Demo samples can be retaken freely.
- [QR download](qr-download.md) and [printing](printing.md) have their own pages.
- "Finish" ends the visit and clears all visitor data on the tablet. A download
  link already made keeps working until it expires.

## Image size
Portraits are 1K 2:3 PNGs (836 x 1254 px) and are never upscaled. Filling a
4 x 6 inch print, that is about 209 dots per inch, below the usual 300.

## Still needed
Public hosting for download links, and a physical printer.
