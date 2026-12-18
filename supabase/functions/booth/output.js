// The fixed output of every portrait. These are deliberately not settings: no
// environment variable and no request from the kiosk can raise them.
export const RESOLUTION = '1k';
export const ASPECT_RATIO = '2:3';
export const FORMAT = 'png';
export const MEDIA_TYPE = 'image/png';
export const COUNT = 1;

// The size the model returned at 1k and 2:3, and the largest mock result
export const WIDTH = 836;
export const HEIGHT = 1254;
// A returned image above these is not 1k. 1.5k has about twice the pixels.
export const MAX_LONG_EDGE = 1280;
export const MAX_PIXELS = 1_100_000;

// The private Storage bucket that holds every archived portrait
export const BUCKET = 'portraits';
