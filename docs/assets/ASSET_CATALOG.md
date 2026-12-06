# Asset catalogue

Every sprite the building view uses, with where it comes from and how it is anchored. Rows marked
**prototype** are drawn in code today (`web/render/section.js`) and are replaced by sprites in milestone 3.
Anchors follow [SPRITE_GUIDELINES.md](SPRITE_GUIDELINES.md): the front-left corner of the footprint on the floor. Projection: front cutaway, 16 px per tile (ADR 0009).

| Name | Category | Source | Licence | Footprint (tiles) | Size (px) | Perspective | Animated | Anchor | Used for | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| floor-wood, floor-carpet-*, floor-tile, floor-raised, floor-vinyl, floor-grass, floor-concrete | architecture | drawn in code | MIT | 1x1 | 16 across, 7 deep | front cutaway | no | front-left | room finishes by kind | prototype |
| back-wall-paint, back-wall-window, side-brick | architecture | drawn in code | MIT | edge | set in M3 | front cutaway | no | wall foot | back walls, building sides | prototype |
| partition, glass-front, door-wood, door-steel-card-reader | architecture | drawn in code | MIT | edge | set in M3 | front cutaway | no | wall foot | room walls, fronts, doors | prototype |
| lift | architecture | drawn in code | MIT | 3x3 | set in M3 | front cutaway | planned (doors) | front-left | core | prototype |
| stairs | architecture | drawn in code | MIT | 3x4 / 2x4 | set in M3 | front cutaway | no | front-left | core, emergency stairs | prototype |
| desk, bench, console, table, chair | furniture | drawn in code | MIT | 2x1, 1x1 | set in M3 | front cutaway | screens planned | front-left | workspaces, labs, NOC, meetings | prototype |
| rack, cooling, ups | infrastructure | drawn in code | MIT | 1x3, 1x1 | set in M3 | front cutaway | LEDs planned | front-left | servers, electrical | prototype |
| counter, fridge, coffee, vending, water, tv, couch, rug, shelf | appliances, furniture | drawn in code | MIT | various | set in M3 | front cutaway | some planned | front-left | kitchen, café, lounge, library | prototype |
| plant, crate, toolwall, sign, extinguisher | environment | drawn in code | MIT | 1x1 | set in M3 | front cutaway | no | front-left | everywhere | prototype |
| people (layered) | characters | to be drawn (original) | MIT | 1x1 | 16x32 per frame | front cutaway, 4 directions + mirror | yes | (8, 30) | agents and NPCs | planned, milestone 4 |

When a sprite file is added, its row gets the file path, the real pixel size, the frame count and a
licence row in [ASSET_LICENSES.md](ASSET_LICENSES.md).
