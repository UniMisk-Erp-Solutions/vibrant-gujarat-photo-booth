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
    goneHelp: 'Download links work for a short time only.',
    busy: 'Something went wrong. Please scan the code again in a moment.',
  },
  gu: {
    title: 'તમારું ગુજરાત પોર્ટ્રેટ',
    button: 'ફોટો ડાઉનલોડ કરો',
    expires: 'આ લિંક આશરે {minutes} મિનિટમાં બંધ થશે. તમારો ફોટો હમણાં જ સાચવી લો.',
    sample: 'ડેમો નમૂનો. AI વપરાયું નથી.',
    gone: 'આ લિંકની મુદત પૂરી થઈ ગઈ છે.',
    goneHelp: 'ડાઉનલોડ લિંક થોડા સમય માટે જ કામ કરે છે.',
    busy: 'કંઈક ખોટું થયું. થોડી વારમાં ફરી કોડ સ્કેન કરો.',
  },
  hi: {
    title: 'आपका गुजरात पोर्ट्रेट',
    button: 'फ़ोटो डाउनलोड करें',
    expires: 'यह लिंक लगभग {minutes} मिनट में बंद हो जाएगा। अपनी फ़ोटो अभी सहेज लें।',
    sample: 'डेमो नमूना। AI का उपयोग नहीं हुआ।',
    gone: 'इस लिंक की अवधि समाप्त हो गई है।',
    goneHelp: 'डाउनलोड लिंक कुछ समय के लिए ही काम करते हैं।',
    busy: 'कुछ गड़बड़ हो गई। कृपया थोड़ी देर में कोड फिर स्कैन करें।',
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

/** Several places a portrait can be kept; the first that knows the token answers. */
export function joinStores(...stores) {
  const list = stores.filter(Boolean);
  // A store that cannot be asked does not hide an answer from another one; if nobody
  // answers and one could not be asked, that is reported instead of "expired"
  const ask = async (method, token) => {
    let failure = null;
    for (const store of list) {
      try {
        const found = await store[method](token);
        if (found) return found;
      } catch (error) {
        failure = error;
      }
    }
    if (failure) throw failure;
    return null;
  };
  return { info: (token) => ask('info', token), image: (token) => ask('image', token) };
}

// `store` is { info(token), image(token) }: see shares.js (fileStore) and archive.js
export function downloadRouter(store) {
  const routes = Router();
  const languageOf = (req) => (typeof req.query.lang === 'string' && Object.hasOwn(TEXT, req.query.lang) ? req.query.lang : 'en');

  routes.get('/d/:token', async (req, res) => {
    const lang = languageOf(req);
    const text = TEXT[lang];
    let info;
    try {
      info = await store.info(req.params.token);
    } catch {
      // The archive could not be asked: not the same as an expired link
      return send(res, 503, lang, text.title, `<p>${text.busy}</p>`);
    }
    if (!info) return send(res, 410, lang, text.gone, `<p>${text.goneHelp}</p>`);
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

  routes.get('/d/:token/photo.png', async (req, res) => {
    let picture;
    try {
      picture = await store.image(req.params.token);
    } catch {
      return res.status(503).set(HEADERS).json({ detail: { code: 'unavailable' } });
    }
    if (!picture) return res.status(410).set(HEADERS).json({ detail: { code: 'expired' } });
    const disposition = req.query.download === '1' ? 'attachment' : 'inline';
    res.set(HEADERS);
    res.set('Content-Disposition', `${disposition}; filename="${FILENAME}"`);
    res.type('image/png').send(picture);
  });

  return routes;
}
