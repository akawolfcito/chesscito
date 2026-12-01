import { resolveThemeAsset } from "@/lib/themes/resolve-theme-asset";
import { BOARD_COSMETIC_THEMES } from "@/lib/themes/theme-registry";
import type { BoardAssets } from "./types";

/** Final art is authored through the existing Theme Builder. Product readiness
 * is checked by state/purchase services before canonical paths are selected.
 * Temporary images have a separate, local-development-only HTTP endpoint. */
export function getBoardAssets(
  assetKey: string,
  options: { developmentPreview?: boolean } = {},
): BoardAssets | null {
  if (!Object.prototype.hasOwnProperty.call(BOARD_COSMETIC_THEMES, assetKey)) return null;
  if (options.developmentPreview) {
    return {
      frame: "/api/dev/cosmetic-assets/frame",
      light: "/api/dev/cosmetic-assets/light",
      dark: "/api/dev/cosmetic-assets/dark",
    };
  }
  const frame = resolveThemeAsset("board.frame", "default", assetKey);
  const light = resolveThemeAsset("board.tile.light", "default", assetKey);
  const dark = resolveThemeAsset("board.tile.dark", "default", assetKey);
  return frame && light && dark ? { frame, light, dark } : null;
}
