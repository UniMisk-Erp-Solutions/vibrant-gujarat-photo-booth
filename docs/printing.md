# Printing

## Purpose
Print the portrait on 4 x 6 inch paper.

## How it works
- The print screen shows the sheet as it will print. 4:6 is the same shape as the
  2:3 portrait, so nothing is cropped or stretched.
- "Print Photo" opens the device's print dialog (`window.print()`).
- A print stylesheet hides the app and prints one 4 x 6 inch page holding only the
  portrait (`src/pages/DeliveryPages.css`, `services/printService.js`).
- The inactivity timeout is held while the dialog is open, for 2 minutes at most.
- The app cannot tell whether paper came out, so it never says it did.

## Needs setting up
| Item | Detail |
| ---- | ------ |
| Printer | A 4 x 6 photo printer, such as a dye-sublimation model |
| Android tablet | The maker's print service app, and the printer on the same network or USB. The visitor or staff confirm in Android's print window; choose 4 x 6 and no margins |
| Windows PC kiosk | Printer set as default with 4 x 6 paper; Chrome's `--kiosk-printing` prints without a window |
| Flutter WebView (later) | `window.print()` does nothing there. The app says printing is unavailable; Flutter will need a native print bridge |

Printers that cannot print borderless leave a thin white edge. The portrait is
836 x 1254 px, about 209 dots per inch at this size.

## Tested
Chrome produced a single 288 x 432 pt (4 x 6 inch) page filled by the portrait.
No physical printer has been used.
