import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { buildThemeCatalog } from "@/lib/themes/catalog";
import { updateRegistrySource } from "@/lib/themes/registry-source";
import { resolveUploadTarget } from "@/lib/themes/upload-target";
import { THEMES } from "@/lib/themes/theme-registry";
import { getBoardAssets } from "../board-assets";

describe("Celestial Board Theme Builder authoring", () => {
  it("only exposes the three allowed slots in the existing builder", async () => {
    const catalog = await buildThemeCatalog("celestial-board", async (base) => ({ file: `${base}.png`, width: 90, height: 90, format: "png", mtime: 0, bytes: 1, hasBackup: false }));
    expect(catalog?.slots.map((slot) => slot.key)).toEqual(["board.frame", "board.tile.light", "board.tile.dark"]);
    expect(THEMES["celestial-board"].assets["board.piece.white.rook"]).toBe(THEMES["candy-forest"].assets["board.piece.white.rook"]);
  });

  it("resolves authoring paths and exact source dimensions", () => {
    expect(resolveUploadTarget("celestial-board", "board.frame", "default")).toMatchObject({ ok: true, basename: getBoardAssets("celestial-board")!.frame, exactSize: { width: 1024, height: 1012 } });
    expect(resolveUploadTarget("celestial-board", "board.tile.light", "default")).toMatchObject({ ok: true, exactSize: { width: 90, height: 90 } });
    expect(resolveUploadTarget("celestial-board", "board.piece.white.rook", "default").ok).toBe(false);
    expect(resolveUploadTarget("celestial-board", "hub.bg", "default").ok).toBe(false);
  });

  it("can edit cosmetic definitions without modifying the free theme", () => {
    const source = readFileSync(path.join(process.cwd(), "src/lib/themes/theme-registry.ts"), "utf8");
    const updated = updateRegistrySource(source, "celestial-board", "board.frame", "default", { mode: "asset", path: "/art/cosmetics/celestial-board/approved-frame" });
    expect(updated).toContain('default: { mode: "asset", path: "/art/cosmetics/celestial-board/approved-frame" }');
    const start = source.indexOf("export const BOARD_COSMETIC_THEMES");
    expect(updated.slice(0, start)).toBe(source.slice(0, start));
  });
});
