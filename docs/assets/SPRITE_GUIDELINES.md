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

- Tile 64 x 32. Footprint in whole tiles. The anchor is the front (bottom) corner of the footprint
  diamond, in pixels from the image's top-left.
- Objects that face a direction come in SE and SW; NE and NW are made by mirroring only if the object
  is symmetric.
- Characters: 32 x 48 frames, anchor (16, 44); layers line up pixel for pixel across all bodies.

## Making original sprites

1. Sketch, or use an AI image as a reference only.
2. Draw at 1x in Aseprite or LibreSprite with the palette loaded and the iso grid on (64 x 32).
3. Check: 2:1 lines, top-left light, three tones per object, 1 px outline in a dark shade, no stray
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

## A licensed pack as a local skin

`node tools/skin.mjs <folder>` (milestone 3) maps a downloaded pack onto our names with a small mapping
file and builds the atlas into `~/.claude/agentarium/skins/<name>/`. The page loads a skin only from the
local server; skins are never committed or published.
