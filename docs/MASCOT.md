# Making "little me" (the mascot) with Gemini

You need **3 images** of the same cartoon you: `neutral`, `happy`, `sad`.
The site draws the pupils itself on `neutral`, so its eyes follow the visitor's cursor.
That's why `neutral` must have **blank white eyes**.

## Steps

1. Open Gemini (image generation), upload **one clear, front-facing photo of yourself**
   (good light, looking at the camera, shoulders visible).
2. Paste **Prompt 1**. Regenerate until you like it. This is the master character.
3. In the **same chat**, paste **Prompt 2** and then **Prompt 3**, so the character stays identical.
4. Download all three and save them as `neutral.png`, `happy.png`, `sad.png` in a folder, e.g. `avatar_raw/`
   (don't commit this folder).
5. Run:
   ```
   python scripts/prepare_avatar.py avatar_raw
   ```
   It removes the green background, crops all three identically, writes `public/avatar/*.png`,
   and prints the eye positions.
6. In `src/data/avatar.js`, paste the eye positions into `eyes.neutral` and set `useImages: true`.
   (Or just tell Claude "avatar images are in avatar_raw" and it will do steps 5–6.)

## Prompt 1: neutral (the master)

```
Turn the person in this photo into a cute stylized 3D cartoon character, like a modern
animated movie: slightly oversized head, soft rounded features, clean smooth shading.
Keep them clearly recognizable: same face shape, skin tone, hairstyle, hair colour,
facial hair and glasses (if any).

Framing: head and shoulders only, facing the camera straight on, perfectly centred.
The shoulders touch the bottom edge of the image; a little empty space above the hair.
Square 1:1 image.

Outfit: plain dark charcoal t-shirt or hoodie with a thin cyan (#22d3ee) accent at the collar.
No text, no logos.

Expression: calm, friendly, mouth closed in a small smile.

IMPORTANT, the eyes: both eyes are completely blank, solid white ovals with NO iris,
NO pupil and NO reflection, like a cartoon whose pupils will be added later.
Eyebrows still visible.

Background: one flat, solid, pure green colour (#00FF00) filling the entire background.
No gradient, no shadow, no floor, no vignette, nothing else in the image.
```

If Gemini still draws pupils, follow up with:
`Same image, but erase the pupils and irises: make both eyes plain solid white ovals.`

## Prompt 2: happy

```
Same character, same outfit, same size, same position and framing, same pure green
(#00FF00) background. Only change the expression: very happy, eyes closed into upward
curved arcs (^ ^), big open-mouth grin, light pink blush on the cheeks.
Square 1:1.
```

## Prompt 3: sad

```
Same character, same outfit, same size, same position and framing, same pure green
(#00FF00) background. Only change the expression: comically sad and crying, eyebrows
raised in the middle, wobbly frown, big tears streaming down both cheeks
(normal eyes with pupils are fine here). Square 1:1.
```

## Checklist before running the script

- [ ] All three have the **same framing** (head the same size and in the same spot). If one drifts, regenerate it.
- [ ] Background is **flat green** right to the edges (no shadow under the shoulders).
- [ ] No green in the character itself (no green shirt or green glasses). If there is, use magenta (#FF00FF) for all three instead; the script detects the background colour automatically.
- [ ] Neutral eyes are **empty white**.

## Optional

- **Different style:** swap the first paragraph of Prompt 1 for
  `Turn the person in this photo into a flat vector sticker illustration with clean bold outlines and minimal shading.`
- **No eye tracking:** if you'd rather keep Gemini's own eyes, remove `eyes.neutral` in `avatar.js`. The mascot still works, it just won't look at the cursor.
- **Chat avatar:** `happy.png` is also used as the avatar in the "Ask me anything" chat.
