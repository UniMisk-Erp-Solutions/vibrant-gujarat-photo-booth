// The pages a visitor's phone opens from the QR code.
//
// These are the only routes that may be visible beyond the booth computer. They
// need no pairing: the unguessable token in the address is the permission.
import { Router } from 'express';

export const FILENAME = 'vibrant-gujarat-portrait.png';
const HEADERS = {
  'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
};

export const TEXT = {
  en: {
    title: 'Your Gujarat Portrait',
    button: 'Download photo',
    expires: 'This link stops working in about {minutes} minutes. Save your photo now.',
    sample: 'Demo sample. No AI was used.',
    gone: 'This link has expired.',
    goneHelp: 'Portraits are deleted after a short time.',
  },
  gu: {
    title: 'તમારું ગુજરાત પોર્ટ્રેટ',
    button: 'ફોટો ડાઉનલોડ કરો',
    expires: 'આ લિંક આશરે {minutes} મિનિટમાં બંધ થશે. તમારો ફોટો હમણાં જ સાચવી લો.',
    sample: 'ડેમો નમૂનો. AI વપરાયું નથી.',
    gone: 'આ લિંકની મુદત પૂરી થઈ ગઈ છે.',
    goneHelp: 'પોર્ટ્રેટ થોડા સમય પછી કાઢી નાખવામાં આવે છે.',
  },
  hi: {
    title: 'आपका गुजरात पोर्ट्रेट',
    button: 'फ़ोटो डाउनलोड करें',
    expires: 'यह लिंक लगभग {minutes} मिनट में बंद हो जाएगा। अपनी फ़ोटो अभी सहेज लें।',
    sample: 'डेमो नमूना। AI का उपयोग नहीं हुआ।',
    gone: 'इस लिंक की अवधि समाप्त हो गई है।',
    goneHelp: 'पोर्ट्रेट कुछ समय बाद हटा दिए जाते हैं।',
  },
};

const page = (lang, heading, body) => `<!doctype html>
<html lang="${lang}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${TEXT[lang].title}</title>
<style>
body{margin:0;padding:1.5rem;background:#0b1e17;color:#faf7f0;font:1.05rem/1.5 system-ui,sans-serif;text-align:center}
h1{font:600 1.8rem/1.35 Georgia,serif}
img{display:block;width:100%;max-width:26rem;height:auto;margin:1rem auto}
a{display:block;max-width:26rem;margin:1rem auto;padding:1rem;border-radius:999px;background:#b96545;color:#faf7f0;font-weight:700;text-decoration:none}
p{color:#e9ddc9}
</style>
<h1>${heading}</h1>
${body}
`;

function send(res, status, lang, heading, body) {
  res.status(status).set(HEADERS).type('html').send(page(lang, heading, body));
}

export function downloadRouter(shares) {
  const routes = Router();

  routes.get('/d/:token', (req, res) => {
    const lang = typeof req.query.lang === 'string' && Object.hasOwn(TEXT, req.query.lang) ? req.query.lang : 'en';
    const text = TEXT[lang];
    const found = shares.get(req.params.token);
    if (!found) return send(res, 410, lang, text.gone, `<p>${text.goneHelp}</p>`);
    const [, info] = found;
    const minutes = Math.max(1, Math.round((info.expires - Date.now() / 1000) / 60));
    const sample = info.placeholder ? `<p><strong>${text.sample}</strong></p>` : '';
    // The token matched a strict pattern, so it is safe to put back in the page
    const source = `/d/${req.params.token}/photo.png`;
    send(
      res,
      200,
      lang,
      text.title,
      `${sample}<img src="${source}" alt="${text.title}">` +
        `<a href="${source}?download=1" download="${FILENAME}">${text.button}</a>` +
        `<p>${text.expires.replace('{minutes}', minutes)}</p>`,
    );
  });

  routes.get('/d/:token/photo.png', (req, res) => {
    const found = shares.get(req.params.token);
    if (!found) return res.status(410).json({ detail: { code: 'expired' } });
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.set(HEADERS);
    res.set('Content-Disposition', `${disposition}; filename="${FILENAME}"`);
    res.type('image/png');
    res.sendFile(found[0], { dotfiles: 'allow', cacheControl: false, etag: false, lastModified: false }, (error) => {
      if (error && !res.headersSent) res.status(410).json({ detail: { code: 'expired' } });
    });
  });

  return routes;
}
