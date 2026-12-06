# 0006 Only original or redistributable art; nothing is bought

Status: accepted (2026-12-06). The owner decided: no purchases; the art is drawn by Claude or made with
open-source tools.

## Context
The repository is public and the page is published on GitHub Pages, so every file in `web/` is
redistributed. Research on the suggested sources (details in [ASSET_LICENSES.md](../assets/ASSET_LICENSES.md)):
- ThirdAngle "Isometric Office Pack" ($4.99+) and "Isometric Office Starter" (free) are 2:1 isometric
  office sprites and both forbid redistributing the sprites. No characters.
- Imersa "Office Pixel Art" is top-down 3/4 and forbids redistribution.
- Kenney packs are CC0 and redistributable, but no office set in our projection was found.

## Decision
1. Everything committed is original work made for agentarium (MIT, like the code) or CC0 / another
   licence that allows redistribution, recorded in `ASSET_LICENSES.md` before it is merged.
2. Nothing is bought. Original sprites are produced by Claude (pixel by pixel, as PNG files written by
   a script or drawn in code) and refined with open-source tools such as LibreSprite (GPL-2.0, the tool's
   licence does not apply to what is drawn with it).
3. AI-generated images are allowed only as reference; anything committed is drawn for the project.
4. The owner's reference image (2026-12-06) sets the look; it is not committed, since its own licence
   is not recorded.

## Consequences
- The look depends on original art. Producing about 60 furniture pieces and layered characters is the
  largest piece of the redesign; milestone 3 starts it and the owner reviews it against the reference.
