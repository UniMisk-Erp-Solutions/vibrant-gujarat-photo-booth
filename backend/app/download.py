"""The pages a visitor's phone opens from the QR code.

These are the only routes that may be visible beyond the booth computer. They
need no pairing: the unguessable token in the address is the permission.
"""

import time

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, HTMLResponse

from .shares import Shares

FILENAME = "vibrant-gujarat-portrait.png"
HEADERS = {
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
}

TEXT = {
    "en": {
        "title": "Your Gujarat Portrait",
        "button": "Download photo",
        "expires": "This link stops working in about {minutes} minutes. Save your photo now.",
        "sample": "Demo sample. No AI was used.",
        "gone": "This link has expired.",
        "goneHelp": "Portraits are deleted after a short time.",
    },
    "gu": {
        "title": "તમારું ગુજરાત પોર્ટ્રેટ",
        "button": "ફોટો ડાઉનલોડ કરો",
        "expires": "આ લિંક આશરે {minutes} મિનિટમાં બંધ થશે. તમારો ફોટો હમણાં જ સાચવી લો.",
        "sample": "ડેમો નમૂનો. AI વપરાયું નથી.",
        "gone": "આ લિંકની મુદત પૂરી થઈ ગઈ છે.",
        "goneHelp": "પોર્ટ્રેટ થોડા સમય પછી કાઢી નાખવામાં આવે છે.",
    },
    "hi": {
        "title": "आपका गुजरात पोर्ट्रेट",
        "button": "फ़ोटो डाउनलोड करें",
        "expires": "यह लिंक लगभग {minutes} मिनट में बंद हो जाएगा। अपनी फ़ोटो अभी सहेज लें।",
        "sample": "डेमो नमूना। AI का उपयोग नहीं हुआ।",
        "gone": "इस लिंक की अवधि समाप्त हो गई है।",
        "goneHelp": "पोर्ट्रेट कुछ समय बाद हटा दिए जाते हैं।",
    },
}

PAGE = """<!doctype html>
<html lang="{lang}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>
body{{margin:0;padding:1.5rem;background:#0b1e17;color:#faf7f0;font:1.05rem/1.5 system-ui,sans-serif;text-align:center}}
h1{{font:600 1.8rem/1.35 Georgia,serif}}
img{{display:block;width:100%;max-width:26rem;height:auto;margin:1rem auto}}
a{{display:block;max-width:26rem;margin:1rem auto;padding:1rem;border-radius:999px;background:#b96545;color:#faf7f0;font-weight:700;text-decoration:none}}
p{{color:#e9ddc9}}
</style>
<h1>{heading}</h1>
{body}
"""


def page(lang: str, heading: str, body: str, status: int = 200) -> HTMLResponse:
    html = PAGE.format(lang=lang, title=TEXT[lang]["title"], heading=heading, body=body)
    return HTMLResponse(html, status, headers=HEADERS)


def router(shares: Shares) -> APIRouter:
    routes = APIRouter()

    @routes.get("/d/{token}")
    async def view(token: str, lang: str = "en"):
        lang = lang if lang in TEXT else "en"
        text = TEXT[lang]
        found = shares.get(token)
        if found is None:
            return page(lang, text["gone"], f"<p>{text['goneHelp']}</p>", 410)
        minutes = max(1, round((found[1]["expires"] - time.time()) / 60))
        sample = f"<p><strong>{text['sample']}</strong></p>" if found[1]["placeholder"] else ""
        # The token matched a strict pattern, so it is safe to put back in the page
        source = f"/d/{token}/photo.png"
        return page(
            lang,
            text["title"],
            f'{sample}<img src="{source}" alt="{text["title"]}">'
            f'<a href="{source}?download=1" download="{FILENAME}">{text["button"]}</a>'
            f"<p>{text['expires'].format(minutes=minutes)}</p>",
        )

    @routes.get("/d/{token}/photo.png")
    async def photo(token: str, download: int = 0):
        found = shares.get(token)
        if found is None:
            raise HTTPException(410, detail={"code": "expired"})
        return FileResponse(
            found[0],
            media_type="image/png",
            filename=FILENAME,
            content_disposition_type="attachment" if download else "inline",
            headers=HEADERS,
        )

    return routes
