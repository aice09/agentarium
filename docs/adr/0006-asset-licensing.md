# 0006 Only redistributable art in the repository; licensed packs as an optional local skin

Status: accepted (2026-12-06)

## Context
The repository is public and the page is published on GitHub Pages, so every file in `web/` is
redistributed. Research on the suggested sources (details in [ASSET_LICENSES.md](../assets/ASSET_LICENSES.md)):
- ThirdAngle "Isometric Office Pack" ($4.99+) and "Isometric Office Starter" (free) are true 2:1 isometric
  office sprites on a 64x32 grid, and both forbid redistributing the sprites. No characters.
- Imersa "Office Pixel Art" is top-down 3/4, 32x32, and forbids redistribution.
- Kenney packs are CC0 and redistributable, but no isometric office pack was found; the CC0 "Isometric
  Miniature" packs are other themes.

## Decision
1. Everything committed to the repository is either original work made for agentarium (MIT, like the
   code) or CC0 / another licence that allows redistribution, recorded in `ASSET_LICENSES.md`.
2. Characters are original: layered sprites (body, head, hair, clothes, accessories) drawn for this
   project. No pack provides isometric office characters.
3. Paid or no-redistribution packs can be used as a **local skin**: the user downloads the pack, points
   agentarium at the folder, and an import script builds an atlas into `~/.claude/agentarium/skins/`,
   never into the repository. The demo never uses them.
4. AI-generated images are allowed only as reference or drafts; anything committed is redrawn or
   cleaned by hand at pixel level and recorded as original.

## Consequences
- The default look depends on original art. Producing that art (about 60 furniture pieces, 20 hair
  styles, 12 outfits) is the largest piece of work in the redesign and cannot be done by code alone.
- The style guide uses a 64x32 tile so the ThirdAngle pack can be used as a skin without rescaling.
