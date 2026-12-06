# Asset licences

Every non-code file committed under `web/` must have a row in the first table before it is merged.
Rule (ADR 0006): only original work or assets whose licence allows redistribution go into this public
repository, and nothing is bought.

## In the repository

| Asset | Source | Author | Licence | Attribution |
|---|---|---|---|---|
| All current drawing (`web/office.js`, `web/bot.js`, `web/render/section.js`) | drawn in code for agentarium | agentarium contributors | MIT (same as the code) | none needed |

No image files are committed yet.

## Sources reviewed (2026-12-06)

Read from each source's own page; nothing downloaded or bought. "Not found" means the page did not say.

| Source | Price | Licence (as stated on the page) | Redistribute raw files in a public repo? | Perspective, size | Contents | Use here |
|---|---|---|---|---|---|---|
| [ThirdAngle, Isometric Office Pack](https://thirdangle.itch.io/office-pack) | $4.99 or more | Commercial and non-commercial use, modify freely; credit appreciated, not required; "You may not resell or redistribute the sprites themselves as an asset pack, in a generator, or as training data." | **No** | True 2:1 isometric, 64x64 sprites on a 64x32 grid | 28 objects (reception, desks, cubicles, server rack, foosball...), floor and wall pieces. No characters | Not used: forbids redistribution, and the owner decided not to buy assets |
| [ThirdAngle, Isometric Office Starter](https://thirdangle.itch.io/office-starter) | Free | Same terms as the Office Pack | **No** | True 2:1 isometric, 64x64 on 64x32 | 6 objects, 1 floor, wall pieces, window. No characters. Page marks it "AI Assisted" | Not used: forbids redistribution, and the owner decided not to buy assets |
| [Imersa Studios, Office Pixel Art](https://imersastudios.itch.io/office-pixel-art) | Free / $4.99 / $9.99 tiers | Personal and commercial use; reselling or redistributing (edited or not), AI training and NFTs forbidden; free tier needs credit "Office Pixel Art by Imersa Studios" | **No** | Top-down 3/4, 32x32. **Not isometric** | Up to 77 props, walls, floors, 7 Tiled rooms, 5 animated characters | Not used |
| [Kenney, Isometric Miniature Library](https://kenney.nl/assets/isometric-miniature-library) and related Isometric Miniature packs | Free | CC0 | Yes | Isometric; size not stated | Library, dungeon, farm, prototype themes. No office set found | Possible filler (books, shelves) after a style check |
| [Kenney, Furniture Kit](https://kenney.nl/assets/furniture-kit) | Free | CC0 | Yes | **3D models**, not sprites | 140 furniture models | Possible reference for rendering our own sprites |
| [Tiddybub/2d-assets](https://github.com/Tiddybub/2d-assets) | Free | README: every asset CC0; each pack has a `SOURCE.md` | Yes, per pack, after checking its `SOURCE.md` against the original page | Mixed (top-down, isometric, side) | Curated CC0 packs from OpenGameArt and Kenney. No office pack seen in the part of the index read | Case by case |

## Tools

| Tool | Licence | Notes |
|---|---|---|
| [LibreSprite](https://libresprite.github.io/) | GPL-2.0 | Free; the page does not document command-line export |
| [Aseprite](https://www.aseprite.org/) | Paid (price not shown on the front page) | Advertises a command-line interface and sprite sheet + JSON export |

Using a tool does not affect the licence of what you draw with it.

## Unverified

- Kenney's isometric City and Blocks packs (seen in search results only).
- The rest of the Tiddybub index (only part of it was read).
- Whether the LibreSprite or Aseprite command line can export sheets and JSON in one call (milestone 3 checks before relying on it).
