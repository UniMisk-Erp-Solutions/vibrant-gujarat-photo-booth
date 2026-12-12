// The fixed shape of every portrait: a 1K, 2:3 PNG. The backend enforces this
// for real generations; the on-tablet mock and the result check follow it.
export const OUTPUT = { width: 836, height: 1254, type: 'image/png' };

// The centred 2:3 part of a photo, and the size to draw it at. Never enlarged.
export function outputFrame(photoWidth, photoHeight) {
  const unit = Math.floor(Math.min(photoWidth / 2, photoHeight / 3, OUTPUT.width / 2));
  const sw = Math.min(photoWidth, (photoHeight * 2) / 3);
  const sh = (sw * 3) / 2;
  return {
    sx: (photoWidth - sw) / 2,
    sy: (photoHeight - sh) / 2,
    sw,
    sh,
    width: unit * 2,
    height: unit * 3,
  };
}
