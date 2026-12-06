# Visual style guide

The target look for the building view: the owner's reference image of 2026-12-06 (not committed, see
ADR 0006). A warm, detailed pixel-art office building cut open from the front, every floor visible at
once, like a management sim. This guide fixes the numbers every sprite must follow so assets made at
different times look like one place.

What the reference shows, and so what we draw:
- floors stacked, top floor with big windows and a roof garden, basement with pipes and racks;
- rooms side by side along the back wall, glass fronts, wooden doors, steel doors with card readers on
  restricted rooms, a sign over each room ("DATA CENTER  B1-01");
- a walkway with a glass railing in front of each floor; a stair and lift core in the middle with floor
  numbers; emergency stairs and exit signs;
- brick side walls, a dusk city behind, a street with bollards and lamps below;
- warm pendant lamps, plants everywhere, lots of small people at desks, in meetings, on the stairs.

## Projection and grid (ADR 0009)

| Item | Value |
|---|---|
| Projection | Oblique front view: width straight across, depth up and slightly right, height straight up |
| Tile | 16 px across. One tile of depth moves 7 px up and 2 px right |
| Screen position of a point (x, depth d, height z) | `sx = x * 16 + d * 2`, `sy = base - d * 7 - z` |
| Floor | 12 tiles deep: 9 for the rooms, 3 for the walkway |
| Wall height | 64 px; slab between floors 14 px |
| Visible faces | front, top, right side (the right side at 80 % of the front's brightness) |
| Scaling | Whole or half steps when fitting, `imageSmoothingEnabled = false` |

## Characters

| Item | Value |
|---|---|
| Frame | 16 x 32 px, feet anchored at (8, 30) |
| Height | 24 to 28 px standing (about 1.5 tiles), head 7 to 8 px |
| Directions | front, back, left (right is mirrored), as in the reference |
| Layers, back to front | shadow, body (skin), legs and shoes, torso clothing, head, hair, accessories (glasses, headphones, hat), held prop |
| Variety target | 8 skin tones, 20 hair styles x 8 hair colours, 12 outfits, 6 accessories, 3 body builds |
| Outline | 1 px, a darker shade of the fill (not black) on the outside edge only |

## Palette

A shared 48-colour palette (to be committed as `docs/assets/palette.gpl` with the first final sprites).
Starting ramps, taken from the current office so the views stay related:

| Ramp | Colours |
|---|---|
| Wood floor | `#d6a877` `#c79a68` `#b98a5a` `#ad7f51` `#8b6b4a` `#6f5237` |
| Wall brick | `#b06a55` `#9a5a48` `#8a4f40` `#6b3a2f` |
| Paint / plaster | `#ffffff` `#f4f6fb` `#e8e2d6` `#d3c7b0` |
| Steel / tech | `#dfe6ee` `#aab4c4` `#7c8799` `#4b5366` `#3b4456` `#2a3142` `#1b2030` |
| Plants | `#3ddc97` `#34c88a` `#2f9e6a` and pots `#de8f3d` `#c97a2b` |
| Screens and LEDs | `#5a8fd8` `#5ec8c0` `#3ddc97` `#ffd166` `#ff6b6b` |
| Dusk windows | `#5a6fb0` `#d98a6a` `#f2a65a` `#232b3d` |
| Skin | `#f6d3b3` `#ecc19c` `#e8b48a` `#d39a6e` `#c98d62` `#a8714a` `#9a643f` `#6f4628` |

Each department gets a floor finish (carpet colour or material) from its own ramp so areas read at a
glance: engineering wood, meeting blue carpet, lounge purple carpet, servers dark raised tiles, kitchen
cream tiles, labs light vinyl, garden grass, service areas concrete.

## Light and shadow

- Warm pendant lamps in every room (`#ffd27a`) with a soft glow; a dusk sky outside.
- Each object has three tones: top (lightest), front, right side (about 80 % of the front).
- Contact shadow: a 1-tile ellipse at 25 % black under characters and loose objects.
- Night (day/night cycle, milestone 6): a multiply overlay plus lit sprites for screens, lamps and LEDs.

## Anchors and layering

- Every object sprite is anchored at the **front-left corner of its footprint on the floor**. The
  footprint in tiles is stored with the sprite.
- Draw order per floor: back wall, floor (baked), then row by row from the back wall to the walkway;
  within a row, left to right: partition walls and objects whose front edge is on that row. Characters
  sort into the same rows. Room fronts (glass and doors) after the last room row, then the walkway and
  its railing, then ceiling lamps.
- Signs are drawn by the page at screen resolution, so they stay sharp at any zoom.

## Animation

| State | Frames | Speed |
|---|---|---|
| Walk | 6 per direction | 100 ms |
| Idle / breathing | 2 | 500 ms |
| Type | 2 (hands) | 140 ms |
| Talk | 2 (mouth) | 180 ms |
| Read, think, drink, eat, stretch, celebrate, surprised, error, wave (waiting) | 2 to 4 | 150 to 300 ms |
| Sleep | 2 + floating "z" | 600 ms |

Animations always mirror a real state for agents (ADR 0008).
