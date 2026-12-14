# Splitting a character into rig layers

How to turn one flat anime illustration into a layered PSD that passes `npm run validate` and
loads in the LivLiv Player playground. Two routes:

- **Part A: Nano Banana 3**, Google's image model, which can split a picture into aligned layers. Fast, but it
  repaints hidden areas and sometimes moves parts, so plan on checking and fixing.
- **Part B: by hand in Krita**, slower and fully under your control. Also the fallback for any part the AI gets wrong.

Both end the same way: PNG layers (or a PSD saved from Krita), then `npm run validate -- file.psd`.

Nothing in this guide calls Nano Banana 3 from the repo. There is no API key configured, and none of the prompts
below has been run on a real character yet (see [What is verified](#what-is-verified-and-what-is-not)).

## The layer names and order

Layer names are LivLiv role ids. `_l` means the **image-left** side (the left of the picture), `_r` the
image-right side. Use plain ASCII names: a name containing 左 or 右 is read with the character's own left and right.

Bottom to top, as the PSD layer panel shows them from the bottom up:

| #   | Layer name                               | Required  | Notes                                                                                                                |
| --- | ---------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------- |
| 1   | `tail`                                   | optional  | if supported; behind the back hair and the body                                                                      |
| 2   | `back_hair`                              | yes       | behind the body and the face; painted solid behind the head                                                          |
| 3   | `body`                                   | yes       | torso, arms, clothes                                                                                                 |
| 4   | `neck`                                   | optional  | behind the face                                                                                                      |
| 5   | `face`                                   | yes       | bare skin: no eyes, brows, mouth or hair; forehead painted in                                                        |
| 6   | `blush`, `nose`                          | optional  | if supported; on the face                                                                                            |
| 7   | `eye_l_sclera`, `eye_r_sclera`           | yes       | eye whites                                                                                                           |
| 8   | `eye_l_iris`, `eye_r_iris`               | yes       | on the eye white                                                                                                     |
| 9   | `eye_l_shine`, `eye_r_shine`             | optional  | if supported; on the iris, under the lashes                                                                          |
| 10  | `eye_l_lashes`, `eye_r_lashes`           | yes       | on the iris                                                                                                          |
| 11  | `eye_l_closed`, `eye_r_closed`           | optional  | if supported; closed-eye frames                                                                                      |
| 12  | `brow_l`, `brow_r`                       | yes       |                                                                                                                      |
| 13  | `mouth_closed`                           | one mouth | at least one of `mouth_closed`, `mouth_half`, `mouth_open`, `mouth_round`, `mouth_wide`, `mouth_smile`, `mouth_pout` |
| 14  | `mouth_half`, `mouth_open`, other frames | optional  | extra frames                                                                                                         |
| 15  | `ear_l`, `ear_r`                         | optional  | if supported; animal ears, above the back hair, below the front hair                                                 |
| 16  | `side_hair_l`, `side_hair_r`             | optional  | if supported; side locks, in front of the face                                                                       |
| 17  | `front_hair`                             | yes       | bangs, above the eyes, brows and mouth                                                                               |

"If supported" marks parts that LivLiv 0.7.2 recognises by name but that `main` does not list as optional parts
yet; branch `kumiho/more-layer-types` adds them with their own z-order rules. A character never needs them.
LivLiv 0.7.2 does not recognise `fang` or `fangs`, so draw fangs on a mouth layer.

Required parts on `main`: `back_hair`, `body`, `face`, both eye whites, both irises, both lash layers, both brows,
at least one mouth, and `front_hair`.

---

## Part A: Nano Banana 3

### What the model actually does

From Google's documentation (checked December 14, 2026):

- Model id `gemini-nano-banana-3`. Layer decomposition is **prompt-driven**: there is no `task` parameter for it.
  It is available in the Gemini API (AI Studio, Interactions API on `v1beta`) and on the Gemini platform in
  Google Cloud (Studio page in the Cloud console).
- **One request returns 3 to 6 full-canvas PNG layers**: layer 0 is an opaque background with the foreground
  removed and filled in, and layers 1 to N are transparent foreground parts, each at its original position and
  scale. A rig needs about 13 to 20 parts, so one prompt cannot do it; the passes below split the job.
- **Output is PNGs, not a PSD.** In the Cloud console the layers download together as `images.zip`. Stack them
  yourself (the `png-to-psd` script below, Krita or Photoshop).
- **You can name the layers and the count in the prompt.** Google advises listing the exact parts in
  bottom-to-top order "for predictable layer counts and tighter alignment". The returned files are not named,
  so rename them yourself by looking at each one.
- Settings: leave the background on Auto (setting it to Transparent makes layer 0 transparent too), output PNG,
  thinking high, size 2K, aspect ratio matching the input. Splits can take several minutes; allow a 300 s timeout.
- Known limits in the docs: semi-transparent edges can get colour spill; layer 0 is redrawn across the whole
  frame, so even untouched pixels can shift; transparent outputs can hit safety blocks more often.

What the community rig repos report (their own measurements, not Google's):

- **Parts come back zoomed or shifted** even with "keep exact position" in the prompt. langcore-live2d-studio
  measured the head layer 2.1 to 2.95 times too large on 3 of 17 sheets and re-aligns every layer automatically.
  kumi0708/Live2D-like had to estimate placement per part (the face came back at about half size).
- **Hidden areas get holes**: 8 of 17 archived langcore splits had transparent gaps in the back hair behind the
  face. Hidden areas are painted by the model and can drift from the original style.
- **Small eye parts merge**: langcore notes that below about 400 px per eye the model merges lashes into the iris.
- **Restyling**: live2d-forge avoids feeding one pass's output into the next, because repeated image-to-image
  passes "wash out painterly brush texture and fine facial lineart". Every pass below therefore starts from the
  original art (or a crop of it), never from an earlier output.
- **Content filter**: langcore reports that the words "girl" and "skull" tripped `prohibited_content`; the prompts
  below say "anime character".
- Tools use both styles: several passes of up to 6 layers (langcore, live2d-forge), or one call per part
  (nano-live2d-studio precision mode, the nb3-live2d-rig skill). One call per part costs more requests.

### Preflight: prepare the input image

- [ ] Front-facing, head straight, looking at the viewer, roughly symmetric.
- [ ] Neutral expression: eyes open, mouth closed or a small smile.
- [ ] Waist-up or bust, the whole head in frame with space above the hair.
- [ ] Plain, flat background in a colour that is not in the character. Avoid busy scenery.
- [ ] Eyes, brows and mouth visible; bangs that cover the eyes completely make the eye split guesswork.
- [ ] Around 2K on the long side if you have it (the sample character is 1024x1280). Keep the original file.
- [ ] Canvas aspect close to a supported ratio (for example 3:4 or 2:3), so nothing is padded or cropped.
- [ ] Only art you have the rights to upload.

### The passes, in order

Run each pass on the **original** image (crop a copy if you zoom in; do not feed outputs back in). After each
pass, look at every returned PNG, rename it, and check alignment (see [Check each pass](#check-each-pass)).

| Pass | Input                       | Ask for (bottom to top)                                                                   |
| ---- | --------------------------- | ----------------------------------------------------------------------------------------- |
| 1    | whole image                 | background plate, `back_hair`, `body`, the whole head, `front_hair`                       |
| 2    | whole image, or a head crop | context, `face`, both brows, `mouth_closed`, `front_hair` (and side hair if you split it) |
| 3    | crop of both eyes, enlarged | skin, both eye whites, both irises, both lash layers                                      |
| 4    | whole image (optional)      | closed-eye and open-mouth variants                                                        |

Then split the paired layers (brows, eye whites, irises, lashes) into `_l` and `_r` in Krita: duplicate the
layer, erase the right half on one copy and the left half on the other. langcore splits them by finding the
emptiest column between the eyes; by hand is quick and exact.

#### Pass 1: body, back hair, head (main prompt)

```text
Decompose this anime character illustration into 5 separate full-canvas registered layers for Live2D-style rigging, in back-to-front order. Keep every layer at the EXACT original pixel position, scale, line art, colours and shading (do not re-center, enlarge, crop or restyle any layer). Preserve all visible artwork. Hidden areas must be painted complete, in the same style, so that moving parts never reveal holes.

Layer 0: the plain background only, with the whole character removed and the background filled in.
Layer 1 (back_hair): all the hair behind the head, neck and shoulders. Paint it as one solid, opaque, continuous mass of hair behind the entire head, from the crown through both temples to the nape and behind the jaw, in the darker shadow colour of the hair at the nape. No face-shaped hole, no face outline, no skin.
Layer 2 (body): the neck, torso, arms, hands and clothes only, with the head and all hair removed. Complete the neck up under the jaw and the shoulders and chest behind the hair.
Layer 3 (head): the whole head as drawn: face, eyes, eyebrows, nose, mouth, ears and the front hair and side locks that frame the face, with the chin and face outline complete. No back hair, no neck, no body.
Layer 4 (front_hair): only the front hair: the bangs over the forehead and the hair on top of the head in front of the face, painted complete up to the parting.

Layers 1 to 4 must be transparent PNG layers with clean edges and nothing from other layers. Stacked in order 0 to 4 they must reproduce the original image.
```

Keep layers 1, 2 and 4. Layer 3 is a reference for checking; layer 0 is thrown away.

For characters with tails or animal ears, cut those parts by hand (see [Special cases](#special-cases)) rather than spending a layer slot on them here.

#### Pass 2: face, brows, mouth, front hair

```text
Decompose this anime character illustration (the head) into 5 separate full-canvas registered layers for Live2D-style rigging of the face, in back-to-front order. Keep every layer at the EXACT original pixel position, scale, line art, colours and shading (do not re-center, enlarge, crop or restyle any layer). Do not redraw anything that is visible in the original.

Layer 0: everything that is not listed below: the background, the back hair, the body and neck.
Layer 1 (face): the bare face skin only, with the face outline, chin, ears and blush, and NO eyes, NO eyelashes, NO eyebrows, NO nose shading, NO mouth and NO hair. Paint the forehead, temples and cheeks complete under the bangs and side hair, and continue the same skin behind the eyes and the mouth so the face stays clean when they move.
Layer 2 (brows): both eyebrows only, painted complete where the bangs cover them.
Layer 3 (mouth_closed): only the mouth as drawn, with its lip lines. No surrounding skin.
Layer 4 (front_hair): only the front hair: bangs over the forehead and the top hair in front of the face, including the side locks that frame the face.

Layers 1 to 4 must be transparent PNG layers with clean edges and nothing from other layers. Stacked in order 0 to 4 they must reproduce the original image.
```

If the character has long side locks you want to move separately, and side hair is supported, change layer 4 to
the bangs only and add "Layer 5 (side_hair_l and side_hair_r): the side locks on both sides of the face, painted
complete from root to tip" (6 layers). Split it into `side_hair_l` and `side_hair_r` afterwards.

#### Pass 3: the eyes

Crop the original around both eyes with some margin, and enlarge the crop so each eye is at least about 400 px
wide (langcore's threshold for lashes merging into the iris). Keep the crop's position, so you can paste the
results back at the same offset on a full-size transparent canvas.

```text
Decompose this close-up of a pair of anime eyes into 4 separate full-canvas registered layers for Live2D-style rigging (blinking and eye movement), in back-to-front order. Keep every layer at the EXACT original pixel position, scale, line art and colours (do not re-center, enlarge, crop or restyle any layer). Do not redraw anything that is visible in the original.

Layer 0 (skin): the bare face skin only, with both eyes, eyelashes and eyebrows removed and painted over in clean skin colour.
Layer 1 (eye_sclera): both eye whites only, each painted complete where the iris and eyelashes cover it, with a natural curved lower edge. No iris, no lashes, no outline.
Layer 2 (eye_iris): both irises and pupils only, each painted as a complete round shape including the parts hidden under the upper and lower eyelids.
Layer 3 (eye_lashes): the eyelashes and eyelid lines of both eyes only: the upper lash line, the outer corner lashes and the lower lash line, painted complete where the bangs cover them.

Layers 1 to 3 must be transparent PNG layers with clean edges and nothing from other layers. Stacked in order 0 to 3 they must reproduce the original image.
```

If the highlights should sit on their own layer (`eye_l_shine` / `eye_r_shine`, if supported), ask for 5 layers and
add "Layer 4 (eye_shine): only the white and pale highlight spots on the irises", and add "paint iris colour
where the highlights were" to the iris layer.

#### Pass 4 (optional): closed eyes and an open mouth

These are new drawings, not separations, so expect to touch them up.

```text
Edit this anime character illustration. Keep EVERYTHING exactly as it is, at the exact original pixel position, scale, line art and colours, except the part named below. Output the edited image on the same canvas.

Version A: close both eyes gently, as in a blink: replace each open eye with a soft closed eyelash curve in the same lash colour and thickness, at the same position.
Version B: open the mouth naturally as if saying "ah": keep the upper lip at the original mouth line, lower the lower lip, and paint a small dark mouth interior with a hint of upper teeth, in the same art style.
```

Run it once for A and once for B if asking for both at once gives muddled results. Then, in Krita, put the
original on the bottom, the edited version above it, and erase everything except the closed eyes (for
`eye_l_closed` / `eye_r_closed`, if supported) or the open mouth (for `mouth_open`). LivLiv can also make the other
mouth frames from one mouth, so this pass is optional.

#### Fix-up pass

Attach the **original** image and the faulty layer, and say what is wrong. One problem per request.

```text
Image 1 is the original anime character illustration. Image 2 is one extracted layer, "[layer name]", which has a problem: [describe it, for example "there is a transparent hole in the hair behind where the face is" / "the bangs are still drawn on the face" / "the left and right iris are merged with the eyelashes" / "the layer is enlarged and shifted"].
Redraw ONLY Image 2 as a single full-canvas layer that fixes this problem. Keep every correct pixel of Image 2 at its exact original position, scale, line art and colours, matching Image 1. The result must be the same size as Image 1, with the part at exactly the same place as in Image 1 (do not re-center, enlarge or crop). Keep the transparent background of Image 2 transparent.
```

Often it is faster to fix small problems by hand in Krita than to spend another generation.

### Check each pass

1. Put the original on the bottom layer in Krita at 50% opacity and lay each new layer over it. Edges should
   line up within a pixel or two. If a part came back zoomed or moved, scale and move it back with the
   Transform tool against the original.
2. Hide each covering layer in turn: the back hair should be solid behind the face, the face should be clean
   skin under the bangs, eyes and mouth, and the eye whites should be complete behind the irises.
3. Look for leftovers: bangs on the face, skin on the hair, a second mouth.
4. Make sure every layer has real transparency, not a painted checkerboard or white.

### From PNGs to a PSD

Put the kept layers in one folder, named with a numeric prefix in bottom-to-top order, for example
`01_back_hair.png`, `02_body.png`, ..., `17_front_hair.png`. Every PNG must be the same full-canvas size.

```sh
npm run png-to-psd -- path/to/layers path/to/character.psd
npm run validate -- path/to/character.psd
```

`png-to-psd` names each PSD layer after its file (without `.png` and the numeric prefix) and stacks them in file
name order. If you would rather not rename files, put an `order.txt` in the folder listing one PNG file name per
line, bottom to top. It crops each layer to its visible pixels, warns about fully opaque or fully transparent
layers, and refuses layers of different sizes. Leave the background plate out.

---

## Part B: by hand in Krita

### 1. Canvas setup

1. Open the illustration. **Image > Convert Image Color Space**: RGB, 8-bit integer.
2. Make the background transparent: select the background (Similar Color Selection or Contiguous Selection
   tool) and delete it, or add a transparency mask. Keep a copy of the original on a hidden layer named
   `reference` at the bottom.
3. Keep the canvas between 256 and 4096 px on each side (the validator's range; LivLiv's hard limit is 8192).
4. Work with a hard or slightly soft brush for masks and a soft brush or the colour picker for painted fill.

### 2. Cut out each part

The basic move: select the part, **Cut Selection to New Layer** (`Ctrl+Shift+J`; or copy with `Ctrl+C` and paste
with `Ctrl+V` onto a new layer), then paint back what was hidden underneath on the layer below.

Do it back to front, so each lower layer is filled before the layers above are cut:

1. **`back_hair`**: select the visible back hair and cut it out. Then, on `back_hair`, paint the hair that is hidden
   behind the head: a solid mass from the crown to the nape, in the darker shadow tone of the hair near the
   neck. Use the original hair as a colour source (pick colours with Ctrl+click) and follow the strand
   direction. There must be no face-shaped hole.
2. **`body`**: cut out the torso, arms and clothes. Paint the neck up under the chin and the shoulders under the
   hair, a little past the overlap.
3. **`face`**: this is the layer that matters most. Cut out the visible face skin. Then paint the **hidden face**:
   - Under the bangs: paint the forehead and temples in skin colour, continuing the forehead's shading and the
     hairline shadow softly. Clone from clean cheek or forehead areas with the Clone Brush if the skin has texture.
   - Under the eyes: paint skin over where the eyes, lashes and brows are.
   - Under the mouth and nose: paint skin over the mouth and nose lines.
   - Keep the jaw and chin outline; the face must stay a complete closed shape.

   Check it by hiding every layer above `face`: you should see a blank, clean face.

4. **Eyes**: zoom in to 400% or more.
   - **Eye whites (`eye_l_sclera`, `eye_r_sclera`)**: select the whole eye opening inside the lash lines, including the
     parts the iris covers, and fill it with the eye white colour on a new layer. The white is the window the
     iris moves inside, so it must be the full opening. Paint the soft shadow under the upper lid if the art has one.
   - **Irises (`eye_l_iris`, `eye_r_iris`)**: select the iris and cut it to a new layer. Then complete the round top
     (and bottom) of the iris where the eyelids cover it, in iris colour. If you keep the highlights on the iris,
     that is fine; if you split them off, fill iris colour where they were.
   - **Lashes (`eye_l_lashes`, `eye_r_lashes`)**: select the upper lash line, outer corner lashes and lower lash line.
     A quick way: select dark pixels with Similar Color Selection inside a rough lasso around the eye. Clean up
     with the eraser. Include the lash line hidden under the bangs, drawn in the same weight.
   - Do the image-left eye as `_l` and the image-right eye as `_r`.
5. **Brows (`brow_l`, `brow_r`)**: cut each brow out, and complete any part hidden under the bangs.
6. **Mouth frames**: cut the mouth as drawn to `mouth_closed`. For `mouth_open`, duplicate it, then draw the open
   mouth over it on the duplicate: keep the upper lip line, drop the lower lip, add a dark interior and a thin
   band of upper teeth. Keep the mouth in the same place and width. `mouth_half` is halfway between. One mouth is
   enough to pass the validator.
7. **`front_hair`**: cut out the bangs and the top hair in front of the face. Keep the rounded crown complete.
   Move it to the top of the stack.

Tip: when selecting hair or lashes, a selection that is 1 px too tight leaves a fringe of the old colour on the
layer below. Cut slightly wide, then erase the fringe on the cut layer, or paint over it on the lower layer.

### 3. Name and order the layers

Rename each layer exactly as in [the table above](#the-layer-names-and-order), and drag them into that order,
bottom to top. Delete empty layers. Keep all layers in normal blend mode unless you mean multiply or screen.

### 4. Export a PSD

Hide the `reference` layer and delete it, or leave it out: an extra unknown layer only gives a warning, but a
hidden required layer fails. Then **File > Save As** and choose **Photoshop image (\*.psd)**. Keep RGB 8-bit.

GIMP: export with **File > Export As** and a `.psd` name; name layers the same way in the Layers panel.

### 5. Run the validator

```sh
npm run validate -- path/to/character.psd
npm run validate -- path/to/character.psd --strict   # warnings count as failures too
```

It prints PASS or FAIL and lists each issue with its check name and layer. Typical fixes:

| Message mentions              | Fix                                                                       |
| ----------------------------- | ------------------------------------------------------------------------- |
| `required-parts` missing      | a part is missing or its name is not recognised; check spelling           |
| `role-mapping` unknown        | rename the layer to a role id                                             |
| `lr-pairs`                    | add the missing `_l` or `_r` partner, or the two are on top of each other |
| `z-order`                     | move the named layer above or below the other in the layer panel          |
| `layer-state` empty or hidden | paint the layer, or make it visible                                       |
| `color-format`                | convert to RGB 8-bit                                                      |

Then drop the PSD onto the playground (`npm run dev`) and watch it move.

### Checklist

- [ ] RGB, 8-bit, canvas 256 to 4096 px a side
- [ ] All required parts present, named with role ids, `_l` = image left
- [ ] Back hair solid behind the head; face clean under bangs, eyes and mouth; neck tucked under the chin
- [ ] Eye whites complete behind the irises; irises round under the lids
- [ ] Order bottom to top as in the table; front hair on top
- [ ] No empty layers; required layers visible
- [ ] `npm run validate -- file.psd` prints PASS

---

## Special cases

### Kumiho: dark hair, amber eyes, fox ears, nine tails

- **Fox ears**: LivLiv 0.7.2 knows `ear_l` and `ear_r` (it reads "fox ear L" as `ear_l`), and the
  `kumiho/more-layer-types` branch places them above the back hair and below the front hair. Until the rig gives them
  their own motion, they ride along with the head: putting them on the `front_hair` layer also works and keeps the
  file valid on `main`. Paint the hair behind the base of each ear on whichever layer sits behind them.
- **Nine tails**: `tail` (and `tails`, `tail_1`) is read as `tail`, which belongs behind the back hair and the body.
  Keep all nine on one `tail` layer for now; separate tails would only matter once there is tail physics. On
  `main` the validator has no rule for where `tail` sits, so check by eye that the tails stay behind the body in
  the player. If a tail is drawn in front of the body or hair, it cannot go on `tail`; keep it on the layer it
  overlaps, or leave it for later.
- **Dark hair**: hidden back hair behind the head should be a touch darker than the visible hair, like the
  shadow at the nape, not pure black.
- **Amber eyes**: keep the iris colours saturated and complete the round iris under the lids so the gaze can move.

### Vampire: long silver hair, red eyes

- **Long silver hair**: split it into several strands so it can move in pieces: `back_hair` behind, and the side
  locks as `side_hair_l` and `side_hair_r` (if supported) in front of the face. Several layers named `back_hair`,
  `back_hair_2` all map to `back_hair`, and the validator warns about duplicated one-of-a-kind parts, so prefer the
  side-hair names for extra front strands. Silver hair is light, so fill hidden areas with the light grey shadow
  tone, not white highlights.
- **Fanged mouth**: LivLiv does not recognise `fang`, so draw the fangs on the mouth layers (`mouth_closed`,
  `mouth_open`). Show the fang tips in the closed or smile frame and the full fangs in the open frame.
- **Red eyes**: make the iris layer strong and complete: a full round iris with the pupil, so the red reads
  clearly when the eyes move. Keep the eye white clean behind it.

---

## What is verified, and what is not

Verified from sources on December 14, 2026:

- Model id, prompt-driven decomposition, 3 to 6 PNG layers per request, layer 0 as the inpainted background,
  transparent foreground layers, output order, PNG/Auto settings, 2K and high thinking recommendation, no PSD
  output: [Google Cloud: transparent images and layers](https://docs.cloud.google.com/gemini/platform/models/capabilities/transparent-images),
  [Gemini API image generation docs](https://aistudio.google.com/docs/image-generation).
- Multi-pass pipelines and prompts: [langcore-live2d-studio batch split](https://github.com/Misakago/langcore-live2d-studio/tree/main/scripts/nb3-batch-split),
  [live2d-forge](https://github.com/pengx17/live2d-forge), [nano-live2d-studio](https://github.com/Return7-T/nano-live2d-studio),
  [nb3-live2d-rig skill prompts](https://github.com/gq28/nb3-live2d-rig-skill),
  [nano-banana-3-live2d-rig](https://github.com/fanhhh1103/nano-banana-3-live2d-rig),
  [kumi0708/Live2D-like](https://github.com/kumi0708/Live2D-like). koma-rig was cloned but its prompts were not studied in detail.
- Layer names: checked by calling LivLiv 0.7.2's classifier through this repo's `classifyLayer`.

Not verified:

- None of these prompts has been run on Nano Banana 3. Whether it returns exactly the requested count and
  order for anime character parts, and how well it fills hidden areas, is unknown until someone tries.
- Whether the Gemini consumer app (as opposed to AI Studio and the Cloud console) offers layer decomposition.
- Whether the API returns the layers in the requested order every time; check each PNG by eye.
- Exact Krita menu names can differ between Krita versions.
