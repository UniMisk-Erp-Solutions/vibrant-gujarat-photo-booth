# Wildlife templates (14 and 16 December 2026)

## Purpose
The ten festival and culture themes were replaced with ten Gujarat wildlife
photoshoots, in both the screens and the AI prompts. On 16 December 2026 ten
more were added after them, making twenty. Templates 1-10 were not changed.

## Template map
The ID links the card on screen to its prompt.

| # | ID | Name | Location |
| - | -- | ---- | -------- |
| 1 | `asiaticLion` | Asiatic Lion | Gir National Park |
| 2 | `indianLeopard` | Indian Leopard | Gir National Park |
| 3 | `wildAss` | Indian Wild Ass | Little Rann of Kutch |
| 4 | `blackbuck` | Blackbuck | Velavadar Blackbuck National Park |
| 5 | `flamingo` | Greater Flamingo | Nal Sarovar Bird Sanctuary |
| 6 | `crocodile` | Marsh Crocodile | Gir river |
| 7 | `desertFox` | Indian Desert Fox | Kutch |
| 8 | `bustard` | Great Indian Bustard | Kutch grasslands |
| 9 | `chinkara` | Chinkara | Hingolgadh Wildlife Sanctuary |
| 10 | `slothBear` | Sloth Bear | Jessore Sanctuary |
| 11 | `indianWolf` | Indian Wolf | Velavadar grasslands |
| 12 | `stripedHyena` | Striped Hyena | Gir National Park |
| 13 | `nilgai` | Nilgai | Balaram Ambaji |
| 14 | `fourHornedAntelope` | Four-horned Antelope | Jambughoda |
| 15 | `pangolin` | Indian Pangolin | Shoolpaneshwar |
| 16 | `jungleCat` | Jungle Cat | Gir National Park |
| 17 | `goldenJackal` | Golden Jackal | Gir National Park |
| 18 | `skimmer` | Indian Skimmer | Khijadia Bird Sanctuary |
| 19 | `dalmatianPelican` | Dalmatian Pelican | Porbandar wetlands |
| 20 | `sarusCrane` | Sarus Crane | Thol Lake |

## Implementation
- **Frontend:** `src/data/templates.js` (IDs and artwork). Name, `location` and
  description are in `src/localization` (English, Gujarati, Hindi). Cards and the
  preview screen show the location.
- **Prompts:** `backend/app/prompts.py`. Each is `PEOPLE` + `SCENES[id]` +
  `RULES`. The scenes carry the supplied wording (location line, pose, animal,
  background, photography); the two shared blocks carry the global identity,
  clothing, animal, photography, output and "avoid" rules.
- **Identity and clothing:** the original outfit and accessories are replaced, but
  glasses and head coverings are kept because they are part of how a person looks.
  Couples, families and groups are covered in
  [multi-person](multi-person.md).
- **Unchanged:** model `bytedance/seedream-v5.5/edit`, 1K, 2:3, PNG, one image,
  pairing, keys and spending limits.

## Photographs
All twenty templates show a real photograph of the animal from Wikimedia Commons,
resized to at most 1600 px and saved as WebP in `src/assets/images`. Each card
and preview shows the photographer and licence; sources are in
[CREDITS.md](../src/assets/images/CREDITS.md). `focus` in `templates.js` sets
which part of each photo survives the crop to a card. The preview badge reads
"Sample photo".

The leopard, blackbuck, chinkara and bustard were photographed in Rajasthan, not
Gujarat. Among templates 11-20, the wolf was photographed at Bhigwan
(Maharashtra), the Dalmatian pelican in the Danube delta (Europe, in flight, as no
free wild photograph from India was found), the pangolin at a forest range office,
and the sarus crane photo shows one bird, not a pair. Only the sarus crane is
known to be from Gujarat. Replace them with Gujarat photos when licensed ones are available. The
licences (CC BY-SA) require the credit to stay. The earlier illustrations remain
in `src/assets/templates`, unused.

## Checks
- A backend test checks each ID maps to its own animal and location, and that
  `templates.js` lists the same twenty IDs in the same order as `SCENES`.
- A backend test sends all twenty through the API with a fake WaveSpeed: twenty
  different prompts, each 1K, 2:3, PNG.
- A headless-Chrome run with a fake WaveSpeed chose each of the twenty cards in
  turn with 1, 2 or 4 people: each reached the camera, review and result, and
  each submitted prompt named the right animal and the stated number of people.
- A browser run with a fake WaveSpeed sent all ten through: ten different prompts,
  one submit each, the returned image shown.

## Limits
No real generation has been run with these prompts, so likeness, animal accuracy
and hands are unproven. Trying all twenty once is twenty paid requests (about $0.54); templates 11-20
alone are ten (about $0.27). None was run: only fake providers were used.
