# Prompt redesign proposal (awaiting approval)

**Status: superseded, never implemented.** The templates were changed to the
[wildlife set](wildlife-templates.md) instead.

## Purpose
Replace the ten one-paragraph scene prompts with detailed photoshoot prompts: a
completely new outfit, the visitor's own face, real Gujarat places and a DSLR look.

## What is weak in the current prompts
- One or two sentences per scene: no pose, lens, light direction or framing.
- Clothing is named loosely ("smart modern clothing"), and nothing says to remove
  the original outfit, so parts of it can show through.
- No instruction on how the visitor should sit in the scene (ground shadow, scale,
  matching light), which is what makes a picture look pasted together.
- Places are generic ("a historic Gujarati stepwell", "a lush Gujarat forest").
- Forest Explorer and King of Gir look nearly the same: khaki explorer in a forest.

## How each prompt is assembled
`IDENTITY` + the template's scene block + `STYLE`, as the code does now. The model
takes one text prompt and no separate negative prompt, so the negative instructions
are part of that text. Output stays 1K, 2:3, PNG, one image per request.

## Shared block 1: identity (start of every prompt)
> Edit the uploaded photograph of the visitor into a professional photoshoot. Every
> person must be recognisably the same as in the input: identical face shape, jaw,
> eyes, eyebrows, nose, lips, teeth and smile, skin tone and skin texture, age,
> body build, expression, hairstyle, hair colour and length, facial hair, glasses,
> and any existing head covering, bindi or mark. Do not beautify, smooth, slim,
> lighten, re-age or redraw any face, and do not change gender. Keep the same
> number of people and add no other recognisable person. Completely replace all of
> the original clothing, including collar, sleeves and lower garments: nothing of
> the old outfit, its colours or prints may remain. Choose each person's version of
> the new outfit to match how they already present and their age; children wear a
> child's version. All clothing is modest and well fitted.

## Shared block 2: camera, realism and negatives (end of every prompt)
> A real photograph taken by a professional photographer on a full-frame DSLR with a
> high-quality prime lens: true-to-life colour, natural skin with visible pores,
> real fabric weave and creases, accurate depth of field. The light on the visitor
> matches the light of the location in direction, colour and softness, with natural
> contact shadows and correct scale and perspective. Vertical composition: the
> visitor is the clear subject, framed from about the knees or waist up, the head in
> the upper third with a little space above, the face sharp, unobstructed and well
> lit. Hands natural with five fingers each.
> Not an illustration, painting, cartoon, 3D render, fantasy art or film poster. No
> plastic or airbrushed skin, no glowing edges, no HDR halo, no oversaturation, no
> cut-out or pasted-on look, no distorted or extra limbs, no duplicated people, no
> text, letters, logos, watermarks, frames or borders.

The test suite checks for the words "recognisably the same"; block 1 keeps them.

---

## 1. King of Gir (`kingOfGir`)
- **Identity:** shared block 1. No hat that shades or hides the face or hairline.
- **Clothing:** premium safari outfit: a tailored sand or olive cotton safari shirt
  or field jacket with flap pockets and rolled sleeves, stone-coloured trousers, a
  leather belt; a light scarf for variety. No printed animals or logos.
- **Pose:** relaxed and confident, body turned slightly, one hand resting on a
  wooden viewing rail, eyes to the camera.
- **Background:** a safari park viewing point in Sasan Gir: dry deciduous teak
  forest, red-brown earth, rocks and golden grass. Behind a sturdy, clearly visible
  steel safety fence and a dry moat, well back from the visitor, one adult male
  Asiatic lion with its shorter, darker mane rests on a flat rock.
- **Lighting:** late-afternoon golden sun from the side, soft warm fill on the face.
- **Camera:** editorial safari portrait, 85 mm, f/2.8; lion slightly soft but
  clearly recognisable.
- **Composition:** visitor left or centre in the foreground; lion and fence visible
  in the other third, never overlapping the face.
- **Negative:** no lion beside, touching or facing the visitor closely; no lion on
  the visitor's side of the fence; no African savanna; no cub being held; no roaring
  or attack; no weapons; no crown or king costume.

## 2. Rann Royalty (`rannRoyalty`)
- **Identity:** shared block 1.
- **Clothing:** hand-embroidered Kutchi dress. Women: chaniya choli or long
  embroidered kediyu-style top with a full skirt and odhni, mirror work in maroon,
  indigo and ivory, oxidised silver jewellery. Men: white or indigo kediyu with
  dense Rabari and Ahir embroidery, matching trousers, embroidered waist sash and a
  shawl over one shoulder.
- **Pose:** standing tall, shoulders slightly angled, one hand holding the edge of
  the odhni or shawl so the fabric moves a little in the breeze.
- **Background:** the White Rann of Kutch: flat cracked white salt to a level
  horizon; far behind, small, a decorated camel cart and a few round bhunga huts.
- **Lighting:** just before sunset: low warm sun as a rim light, pastel pink and
  blue sky, bounce light from the salt lifting the face.
- **Camera:** fashion travel editorial, 70 mm, f/2.8.
- **Composition:** low horizon around the visitor's hips, wide calm sky, the visitor
  centred.
- **Negative:** no snow or ice look, no sand dunes, no sea, no heavy crowd, no face
  veil.

## 3. Garba Glamour (`garbaGlamour`)
- **Identity:** shared block 1.
- **Clothing:** festive Navratri dress. Women: vivid chaniya choli with mirror work
  in magenta, turquoise and saffron, bandhani dupatta draped modestly, jhumkas,
  bangles. Men: embroidered kediyu, pleated dhoti-style trousers, colourful
  bandhani waistband.
- **Pose:** caught mid-Garba: a pair of decorated dandiya sticks held at chest
  height, body in a light turn, skirt or kediyu hem swinging, face to the camera.
- **Background:** a large Ahmedabad Navratri ground at night: strings of warm
  lights, marigold garlands, a lit canopy, dancers far behind, motion-blurred and
  not recognisable.
- **Lighting:** soft key flash balanced with warm festival lights, round bokeh.
- **Camera:** event fashion photography, 50 mm, f/2, fast shutter on the visitor.
- **Composition:** visitor centred, a slight diagonal from the movement.
- **Negative:** no stick or dupatta across the face, no blurred face, no stage, no
  banners or neon signs, no extra hands.

## 4. Royal Gujarat (`royalGujarat`)
- **Identity:** shared block 1. Keep any existing head covering exactly as it is.
- **Clothing:** Gujarati royal dress. Men: ivory or deep wine silk achkan with fine
  zari, churidar, layered pearl strands, a silk stole; a royal safa (turban) only if
  the person has no head covering, worn so the whole face stays clear. Women: Patan
  Patola silk in crimson and emerald with a zari border, kundan and pearl jewellery,
  dupatta resting behind the shoulders.
- **Pose:** formal royal portrait: seated upright on a carved wooden chair, or
  standing with one hand on its back, chin level.
- **Background:** a grand hall inspired by Laxmi Vilas Palace, Vadodara: carved
  stone arches, marble floor, stained-glass windows, a brass lamp.
- **Lighting:** soft window light from one side, gentle warm fill, rich shadows.
- **Camera:** heritage portrait, 85 mm, f/3.5.
- **Composition:** near-symmetrical, arch framing the head from behind, three-quarter
  length.
- **Negative:** no crown, sword or weapon, no jewellery covering the face, no
  European palace, no oil-painting look.

## 5. Unity Icon (`unityIcon`)
- **Identity:** shared block 1.
- **Clothing:** stylish travel photoshoot outfit: a well-cut linen blazer or
  overshirt in navy, rust or cream, plain top, tailored trousers. Women may wear a
  contemporary kurta set or a smart jacket with trousers. No prints or brands.
- **Pose:** walking pause or lean on a railing, body turned a little toward the
  statue, face to the camera, easy smile as in the input.
- **Background:** the viewing promenade at Ekta Nagar: the complete Statue of Unity,
  the bronze-clad standing figure of Sardar Vallabhbhai Patel with a shawl over the
  shoulders, on its island in the Narmada, with the river and Satpura hills.
- **Lighting:** clear morning sun, blue sky with light cloud.
- **Camera:** premium travel magazine, 35 mm, f/5.6 so the monument stays sharp.
- **Composition:** visitor large in one lower side; the whole statue, head to base,
  in the other, not cropped and not behind the visitor's head.
- **Negative:** no second statue, no altered pose or face of the statue, no visitor
  as tall as the monument, no skyscrapers, no sunglasses added.

## 6. Saputara Escape (`saputaraEscape`)
- **Identity:** shared block 1.
- **Clothing:** hill-station holiday layers: a soft knit sweater or light quilted
  jacket in mustard, teal or cream, a woven shawl or scarf, dark casual trousers.
- **Pose:** seated sideways on a low stone wall, or leaning on a wooden viewpoint
  rail, both hands around a clay cup of tea held low.
- **Background:** a Saputara viewpoint in the monsoon: layered Sahyadri hills, the
  lake below, a ropeway line in the distance, drifting mist, wet green foliage.
- **Lighting:** soft overcast light with a brighter break in the clouds behind.
- **Camera:** candid lifestyle travel photograph, 50 mm, f/2.8, cool fresh colours.
- **Composition:** visitor on a third, valley and lake opening across the rest.
- **Negative:** no snow or snowy peaks, no pine-covered Himalayan look, no heavy
  rain on the face, no umbrella over the face.

## 7. Tribal Heritage (`tribalHeritage`)
- **Identity:** shared block 1. No face paint, tattoos or markings added.
- **Clothing:** dignified festive dress inspired by the Rathwa community of Chhota
  Udaipur: handwoven cotton in deep red, indigo and white with woven borders;
  women a draped sari-style garment with blouse; men a kurta-style shirt, dhoti and
  woven shoulder cloth; authentic heavy silver necklaces and armlets.
- **Pose:** calm and proud, standing or seated on a low wooden stool, hands relaxed.
- **Background:** the courtyard of a village home with an earthen wall carrying a
  genuine Pithora painting of horses in bright natural colours, terracotta pots.
- **Lighting:** open shade with warm reflected light from the earth.
- **Camera:** documentary environmental portrait, 50 mm, f/4, honest colour.
- **Composition:** visitor centred, the painting clearly readable behind.
- **Negative:** no costume-party or caricature look, no feathers, no weapons, no
  bare torso, no poverty styling.

## 8. Heritage Legacy (`heritageLegacy`)
- **Identity:** shared block 1.
- **Clothing:** classic refined Indian dress in quiet colours that stand out from
  sandstone: women a deep indigo or bottle-green handloom silk sari with a narrow
  zari border; men an ivory or charcoal bandhgala jacket with trousers.
- **Pose:** descending or pausing on a stone step, one hand lightly near a carved
  pillar, looking to the camera over a slight turn of the shoulder.
- **Background:** Rani ki Vav at Patan: tiers of carved sandstone pillars and
  sculpted wall panels receding into depth.
- **Lighting:** a single shaft of warm morning sun across the visitor, cooler shade
  behind.
- **Camera:** architectural fashion editorial, 35-50 mm, f/4.
- **Composition:** repeating pillars leading the eye to the visitor, strong depth.
- **Negative:** no water over the steps, no crumbling fantasy ruin, no temple idols
  overlapping the head, no other tourists.

## 9. Forest Explorer (`forestExplorer`)
- **Identity:** shared block 1.
- **Clothing:** modern trekking kit, unlike the safari look: a rust-orange or deep
  blue technical rain shell, open, over a dark tee, cargo trousers, backpack straps
  and a pair of binoculars held at the chest.
- **Pose:** mid-trail, one foot on a mossy rock, binoculars just lowered, turning to
  the camera.
- **Background:** the monsoon forest of the Dangs (Purna sanctuary): tall wet teak
  and bamboo, ferns, a rocky stream and a small waterfall, one hornbill on a branch
  far off.
- **Lighting:** dappled green light through the canopy, a soft reflector on the face.
- **Camera:** adventure magazine, 35 mm, f/2.8.
- **Composition:** the trail leading into depth, visitor slightly off centre, tall
  trunks emphasising height.
- **Negative:** no lion, tiger or other large animal, no khaki safari uniform, no
  tropical fantasy plants, no knife or weapon.

## 10. Festival of Kites (`festivalOfKites`)
- **Identity:** shared block 1.
- **Clothing:** bright Uttarayan dress: women a yellow or turquoise cotton kurta or
  chaniya with a bandhani dupatta; men a crisp white or saffron kurta with a
  colourful Nehru-style jacket. Keep existing glasses; add none.
- **Pose:** flying a kite: a wooden firki (spool) held at the waist, the other hand
  raised beside the shoulder on the string, laughing or smiling as in the input.
- **Background:** a rooftop in the old pols of Ahmedabad: terracotta tiles, painted
  parapets, neighbouring roofs, many real paper diamond kites in a blue January sky.
- **Lighting:** crisp bright winter sun, face lit softly, not squinting.
- **Camera:** festive lifestyle photograph, slightly low angle, 35 mm, f/4.
- **Composition:** visitor in the lower two thirds, sky and kites above.
- **Negative:** no string or kite across the face or neck, no climbing on the
  parapet edge, no fireworks, no night sky.

---

## Decisions to confirm
1. **Head coverings:** an existing turban, hijab or other covering is always kept,
   even where the new outfit would differ. A safa is added only in Royal Gujarat,
   to men with none; it hides some hair and can reduce likeness.
2. **Framing:** knees or waist up, not full length. A booth photo is mostly head and
   shoulders, so a full-length picture means a smaller face and an invented body.
3. **Lion:** shown behind a fence in a safari park, as requested.

## Limits
- No prompt guarantees likeness, accurate monuments or perfect hands. The Statue of
  Unity, Rani ki Vav and Pithora art in particular may come out only approximately.
- The new prompts are much longer than the current ones and are untested. Trying
  each template once would be ten paid requests, about $0.27 at the last price, and
  needs separate approval.

## If approved
Only `IDENTITY`, `STYLE` and `SCENES` in `backend/app/prompts.py` change. Template
IDs, UI and image settings stay. The backend tests run against the fake provider,
and this file becomes the record of the prompts.
