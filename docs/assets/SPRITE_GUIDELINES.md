# Sprite guidelines

How to make or import a sprite so it fits. The numbers come from [the style guide](../STYLE_GUIDE.md).

## Files

- PNG, 32-bit with alpha, transparent background, no colour profile, no premultiplied edges.
- Colours from the project palette only (`docs/assets/palette.gpl`, added with the first final sprite).
- One object or one character layer per file; animation frames side by side in one row, equal size.
- Name: `<category>/<name>[-<variant>][-<facing>].png`, lowercase with dashes, for example
  `furniture/desk-dual-se.png`, `characters/hair/ponytail-brown.png`.
- Next to it, `<name>.json`: `{ "footprint": [w, h], "anchor": [x, y], "frames": n, "frameMs": 140,
  "license": "MIT" | "CC0-1.0" | ..., "source": "url or 'original'", "author": "..." }`.

## Grid and anchor

- Front cutaway (ADR 0009): 16 px per tile across, a tile of depth is 7 px up and 2 px right, heights
  straight up. Footprint in whole tiles.
- The anchor is the front-left corner of the footprint on the floor, in pixels from the image's top-left.
- Objects show their front, top and right side. Characters: 16 x 32 frames, anchor (8, 30), facing
  front, back or left (right is mirrored); layers line up pixel for pixel across all bodies.

## Making original sprites

1. Sketch, or use an AI image as a reference only.
2. Draw at 1x in LibreSprite (or any pixel editor) with the palette loaded and a 16 px grid, or write
   the pixels from a script (`tools/`) so the sprite is reproducible.
3. Check: the cutaway angles (7 px up, 2 px right per tile of depth), three tones per object, 1 px outline in a dark shade, no stray
   semi-transparent pixels except the shadow layer.
4. Export the PNG and write the JSON next to it.

AI-generated images never go in unedited, and never as a whole room or floor background: the world is
built from tiles and objects so walls, doors and furniture keep working.

## Import checks (milestone 3 script)

The import script (`node tools/sprites.mjs`) will refuse a sprite that:
- is not a PNG with alpha, or has fully transparent edges with visible colour (halo);
- has frames of different sizes or a width that is not `frames x frameWidth`;
- has an anchor outside the image, or a footprint that does not match the image width;
- has a name that breaks the pattern, or duplicates another file's pixels;
- has no licence, or a licence not in the allowed list for the repository (ADR 0006).

It then packs all sprites into `web/assets/atlas.png` + `atlas.json` with 1 px padding, and the renderer
draws from the atlas with smoothing off.
