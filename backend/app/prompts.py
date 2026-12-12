"""The fixed prompt for each template ID in src/data/templates.js.

Visitors never type prompts. The browser sends a template ID and nothing else.
The identity instruction improves likeness but cannot guarantee it.
"""

IDENTITY = (
    "Edit the photograph of the visitor. Keep the same person or people: preserve "
    "facial features, face shape, skin tone, age, expression, hairstyle, glasses "
    "and facial hair as faithfully as possible. Do not beautify, slim, lighten "
    "skin or change age or gender. Keep every person in the photo and add no other "
    "recognisable people. Change the clothing, setting and lighting only as "
    "described. "
)

STYLE = (
    " Photorealistic cinematic portrait, vertical composition, the visitor's face "
    "clear, well lit and unobstructed, natural hands and proportions. Family "
    "friendly. No text, letters, logos, watermarks or borders."
)

SCENES = {
    "kingOfGir": (
        "The visitor is a wildlife explorer in the Gir forest in Gujarat, wearing "
        "practical khaki expedition clothing, at golden hour. A majestic Asiatic "
        "lion rests calmly on a rock well behind the visitor, at a safe distance."
    ),
    "rannRoyalty": (
        "The visitor stands on the White Rann of Kutch at sunset, the salt desert "
        "stretching to the horizon, dressed in an elegant royal outfit with fine "
        "Kutchi embroidery."
    ),
    "garbaGlamour": (
        "The visitor celebrates Navratri in traditional festive Gujarati Garba "
        "attire with colourful mirror work, holding dandiya sticks, among warm "
        "festival lights and marigold garlands."
    ),
    "royalGujarat": (
        "The visitor wears regal traditional Gujarati clothing with rich Patan "
        "Patola silk and tasteful jewellery, in a heritage palace courtyard with "
        "carved stone arches."
    ),
    "unityIcon": (
        "The visitor stands at a viewpoint with the Statue of Unity and the Narmada "
        "river behind them under a dramatic morning sky, wearing smart modern "
        "clothing."
    ),
    "saputaraEscape": (
        "The visitor enjoys the hill station of Saputara: misty green hills, a lake "
        "below, soft monsoon light, wearing comfortable travel clothing."
    ),
    "tribalHeritage": (
        "A respectful portrait celebrating the tribal arts of Gujarat: the visitor "
        "wears handwoven traditional textiles with authentic craft jewellery, with "
        "Pithora wall paintings behind. Dignified, with no face paint and no "
        "caricature."
    ),
    "heritageLegacy": (
        "The visitor stands among the carved sandstone pillars and steps of a "
        "historic Gujarati stepwell, shafts of warm sunlight, wearing classic "
        "elegant Indian clothing."
    ),
    "forestExplorer": (
        "The visitor is on a nature adventure in a lush Gujarat forest with tall "
        "trees, birds and dappled light, wearing outdoor explorer clothing."
    ),
    "festivalOfKites": (
        "The visitor celebrates Uttarayan on a rooftop, holding a kite spool, a "
        "bright blue sky full of colourful kites behind, wearing cheerful festive "
        "clothing."
    ),
}


def build_prompt(template_id: str) -> str:
    return IDENTITY + SCENES[template_id] + STYLE
