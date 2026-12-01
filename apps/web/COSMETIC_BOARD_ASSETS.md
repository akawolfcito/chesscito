# Celestial Board: Character Studio handoff

## Delivery contract

Celestial Board changes exactly three existing Theme Registry slots. It does not supply pieces, a scene, coordinates, game markers, or a complete baked board image. Price and commercial availability are separate from the art. Initial price: 15 Peones, configured in the database.

| Slot | Current source file | Required pilot source dimensions | Required output basenames |
| --- | --- | --- | --- |
| `board.frame` | `apps/web/public/art/board/borde-tablero-chesscito1.png` | 1024 × 1012 px, RGBA, transparent opening | `/art/cosmetics/celestial-board/frame` |
| `board.tile.light` | `apps/web/public/art/board/casilla-clara.png` | 90 × 90 px, square | `/art/cosmetics/celestial-board/light` |
| `board.tile.dark` | `apps/web/public/art/board/casilla-oscura.png` | 90 × 90 px, square | `/art/cosmetics/celestial-board/dark` |

Deliver **PNG, WebP and AVIF siblings** for each basename (nine files). All three formats of one asset must have identical dimensions and alignment. Use sRGB and preserve frame transparency. No external fonts, scripts, animated formats, or linked resources. PNG is the fallback; WebP/AVIF are selected by the existing browser image-format flow. Texture tiles should cover the complete square; avoid unintended transparency, padding, or blank margins. Existing source tiles have an alpha channel, but transparency is not needed for the new tile artwork.

The dimensions above were measured from current PNG files with Sharp; an older `GameBoard` comment naming a 1040 × 1028 frame was stale. The renderer stretches the source frame into its existing square presentation. Preserve the reference frame's normalized geometry rather than changing the renderer to fit the art.

## Authoring through Theme Builder

Open `/dev/theme-builder` locally and select **Celestial Board (final art pending)**. The same builder now exposes only `board.frame`, `board.tile.light`, and `board.tile.dark` for this family. The upload resolver enforces the dimensions in the table. Its default variants write to the canonical final basenames above and generate the existing format triplets. Inherited pieces and all other slots are excluded from this family's authoring scope. Cosmetic runtime resolves these same default variants, independently of the player's PRO/Training Pass visual tier. Updating local art does not mark the product commercially ready.

## Exact geometry

The `GameBoard` outer box is 1:1 at runtime. Its maximum default width is `23.5rem` (376 CSS px with a 16 px root font) inside the app's mobile layout, whose cap is 390 px. The tiles form an 8 × 8 grid under the transparent frame.

Normalized opening insets, as percentages of the square board:

- Top: **3.4%**
- Right: **3.56%**
- Bottom: **3.99%**
- Left: **3.65%**
- Opening width: **92.79%**; opening height: **92.61%**.
- Each cell: **12.5%** of its opening dimension.

Equivalent continuous source-image opening for the required 1024 × 1012 frame:

- Left x = **37.376 px**; right x = **987.5456 px**.
- Top y = **34.408 px**; bottom y = **971.6212 px**.
- Opening width = **950.1696 px**; height = **937.2132 px**.

These coordinates describe the layout contract; do not round them into new CSS measurements. Use the current frame as the alignment/alpha template. The frame must leave the playable opening clear. Do not bake checkerboard squares, pieces, shadows crossing cell centers, coordinate letters, or rank numbers into the frame. GameBoard draws coordinates and pieces independently, above the frame. Keep border details legible under the existing green/yellow coordinate text. The frame itself does not rotate when the player is black; cell and coordinate order do.

## Review checklist

- [ ] Transparent opening matches the reference frame at all eight edges/corners.
- [ ] Both tiles remain visibly distinct under all pieces, markers, highlights and selection states.
- [ ] Coordinates remain legible at mobile width; no labels are baked into art.
- [ ] No piece, scenario, PRO or Training Pass assets are changed.
- [ ] PNG/WebP/AVIF agree in size, alpha and alignment.
- [ ] Preview and live GameBoard look identical with both orientations.
- [ ] Verify at 320 px and 390 px mobile viewports; verify exercise and Arena overlays.
- [ ] Approve final asset files before marking the database product `assets_ready=true`.
- [ ] Enable commercial sales only in a separate, explicitly authorized release.

## Local temporary art

Until final art is approved, local development generates a blue-tinted version of existing frame/tiles in memory at `/api/dev/cosmetic-assets/{frame,light,dark}.{png,webp,avif}`. Nothing is written into `public/`. This route returns 404 outside local development, including hosted preview and production. It is test art, not the final Celestial Board design, and cannot qualify a commercial launch. Temporary assets preserve the existing dimensions and alpha.

Publishing a new family of final files still requires the existing manual app publication process. After code/assets are present, changing the product price or availability is a database configuration operation. No remote asset publisher is part of this iteration.
