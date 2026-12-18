// A QR code as an SVG data address, for the download link. The pure encoder is used, which needs no Node modules.
import QRCore from 'qrcode/lib/core/qrcode.js';

import { toBase64 } from './util.js';

export function qrCode(url) {
  const { modules } = QRCore.create(url, { errorCorrectionLevel: 'M' });
  const scale = 8;
  const border = 4;
  const size = modules.size + border * 2;
  let path = '';
  for (let y = 0; y < modules.size; y++) {
    for (let x = 0; x < modules.size; x++) {
      if (modules.get(y, x)) path += `M${(x + border) * scale} ${(y + border) * scale}h${scale}v${scale}h-${scale}z`;
    }
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size * scale}" height="${size * scale}" viewBox="0 0 ${size * scale} ${size * scale}">` +
    `<rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
  return `data:image/svg+xml;base64,${toBase64(new TextEncoder().encode(svg))}`;
}
