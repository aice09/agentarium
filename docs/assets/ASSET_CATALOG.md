# Asset catalogue

Every sprite the building view uses, with where it comes from and how it is anchored. Rows marked
**prototype** are drawn in code today (`web/render/iso.js`) and are replaced by sprites in milestone 3.
Anchors follow [SPRITE_GUIDELINES.md](SPRITE_GUIDELINES.md): the front corner of the footprint, at 64x32.

| Name | Category | Source | Licence | Footprint (tiles) | Size (px) | Perspective | Animated | Anchor | Used for | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| floor-wood, floor-carpet-*, floor-tile, floor-raised, floor-vinyl, floor-grass, floor-concrete | architecture | drawn in code | MIT | 1x1 | 64x32 | 2:1 iso | no | (32, 31) | room finishes by kind | prototype |
| wall-outer-brick, wall-outer-window | architecture | drawn in code | MIT | edge | set in M3 | 2:1 iso | no | wall foot | back outer walls | prototype |
| wall-inner, door-frame, door-card-reader | architecture | drawn in code | MIT | edge | set in M3 | 2:1 iso | no | wall foot | room walls, doors | prototype |
| lift | architecture | drawn in code | MIT | 3x3 | set in M3 | 2:1 iso | planned (doors) | front corner | core | prototype |
| stairs | architecture | drawn in code | MIT | 3x4 / 2x4 | set in M3 | 2:1 iso | no | front corner | core, emergency stairs | prototype |
| desk, bench, console, table, chair | furniture | drawn in code | MIT | 2x1, 1x1 | set in M3 | 2:1 iso | screens planned | front corner | workspaces, labs, NOC, meetings | prototype |
| rack, cooling, ups | infrastructure | drawn in code | MIT | 1x3, 1x1 | set in M3 | 2:1 iso | LEDs planned | front corner | servers, electrical | prototype |
| counter, fridge, coffee, vending, water, tv, couch, rug, shelf | appliances, furniture | drawn in code | MIT | various | set in M3 | 2:1 iso | some planned | front corner | kitchen, café, lounge, library | prototype |
| plant, crate, toolwall, sign, extinguisher | environment | drawn in code | MIT | 1x1 | set in M3 | 2:1 iso | no | front corner | everywhere | prototype |
| people (layered) | characters | to be drawn (original) | MIT | 1x1 | 32x48 per frame | 2:1 iso, 4 directions + mirror | yes | (16, 44) | agents and NPCs | planned, milestone 4 |

When a sprite file is added, its row gets the file path, the real pixel size, the frame count and a
licence row in [ASSET_LICENSES.md](ASSET_LICENSES.md).
