# Visual style guide

The target look for the building view: a warm, detailed pixel-art office seen from above at a 2:1
isometric angle, like a management sim. This guide fixes the numbers every sprite must follow so assets
from different hands look like one place.

> **About the references.** The redesign brief points to "the supplied Agentarium visual references".
> No images were attached to that brief. This guide follows the four pixel-office references shared
> earlier (warm wooden floors, dark outlines, small detailed people, plants and appliances) and the
> brief's text. Check it against the references you meant before final art is made.

## Projection and grid

| Item | Value |
|---|---|
| Projection | 2:1 dimetric ("pixel isometric"): one tile is a diamond twice as wide as tall |
| Tile (final art) | **64 x 32 px** diamond. Matches the ThirdAngle isometric office packs, so they work as a local skin (ADR 0006) |
| Tile (current prototype) | 32 x 16 px, flat-shaded boxes; replaced in milestone 3 |
| Screen position of tile (x, y) | `sx = (x - y) * 32`, `sy = (x + y) * 16` (at 64 x 32) |
| Lines | Diagonals step 2 px across, 1 px down. No anti-aliasing |
| Outer wall height | 3 tiles = 96 px (prototype: 44 px) |
| Inner wall (cutaway) | 14 px high with a 2 px light cap, so rooms stay visible (prototype: 7 px) |
| Scaling | Whole or half steps only, `imageSmoothingEnabled = false` |

The view is a dollhouse cutaway: the two back outer walls are full height with windows; inner walls and
the two near outer walls are low.

## Characters

| Item | Value |
|---|---|
| Frame | 32 x 48 px, feet anchored at (16, 44) |
| Height | 36 to 42 px standing, about 1.3 tiles; head 10 to 12 px |
| Directions | 4 drawn (NE, NW, SE, SW); the other 4 mirror |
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

- Light comes from the top left (from the windows on the back wall).
- Each object has three tones: top (lightest), left face (mid), right face (about 82 % of the left).
- Contact shadow: a 1-tile diamond at 25 % black under characters and loose objects; none under
  objects that touch a wall.
- Night (day/night cycle, milestone 6): a multiply overlay plus lit sprites for screens, lamps and LEDs.

## Anchors and layering

- Every sprite has an anchor at the **front corner of its footprint on the floor** (the bottom point of
  the diamond it stands on). Footprint in tiles is stored with the sprite.
- Draw order: floor layer (baked), then everything standing, sorted by the anchor's `x + y`, then by `x`.
  Walls count as standing objects on their tile.
- Overhead objects (hanging lights, signs) are a separate layer above characters.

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
