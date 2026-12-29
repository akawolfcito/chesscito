import { describe, expect, it } from "vitest";

import { buildThemeCatalog, type AssetResolver } from "../catalog";
import { OUTDATED_ART, resolveArtStatus, UNUSED_SLOTS } from "../slot-status";
import { THEMES, type ThemeAssetKey } from "../theme-registry";
import { resolveAssetVariant } from "../asset-variant";

const assets = THEMES["candy-forest"].assets;
const first = OUTDATED_ART.find((record) => record.priority === 1)!;

function resolverWith(sha256: string | null): AssetResolver {
  return async (basename) => ({
    file: `${basename}.png`,
    width: 256,
    height: 256,
    format: "png",
    mtime: 1,
    bytes: 1,
    sha256,
    hasBackup: false,
  });
}

describe("outdated art records", () => {
  it("point at real, editable slots, once each", () => {
    const seen = new Set<string>();
    for (const { slot, variant, outdatedSha256 } of OUTDATED_ART) {
      expect(assets[slot], slot).toBeDefined();
      expect(assets[slot].derivedFrom, slot).toBeUndefined();
      expect(outdatedSha256).toMatch(/^[0-9a-f]{64}$/);
      seen.add(`${slot}:${variant}`);
    }
    expect(seen.size).toBe(OUTDATED_ART.length);
  });

  it("never ask for art in a slot nobody sees", () => {
    expect(OUTDATED_ART.filter(({ slot }) => UNUSED_SLOTS[slot])).toEqual([]);
  });

  it("only name unused slots the registry knows", () => {
    for (const key of Object.keys(UNUSED_SLOTS) as ThemeAssetKey[]) {
      expect(assets[key], key).toBeDefined();
    }
  });
});

describe("resolveArtStatus", () => {
  const old = { file: "/a.png", sha256: first.outdatedSha256 };

  it("asks for new art while the old file is still there", () => {
    expect(resolveArtStatus(first.slot, first.variant, old)?.state).toBe("needed");
  });

  it("clears by itself once the content changes", () => {
    const status = resolveArtStatus(first.slot, first.variant, {
      file: "/a.png",
      sha256: "0".repeat(64),
    });
    expect(status?.state).toBe("replaced");
  });

  it("clears when the variant is set to inherit", () => {
    expect(resolveArtStatus(first.slot, first.variant, null)?.state).toBe("replaced");
  });

  it("asks for a declared image that was never uploaded", () => {
    expect(resolveArtStatus("board.frame", "default", { file: null })?.state).toBe("needed");
  });

  it("keeps optional art out of the to-do list", () => {
    const optional = OUTDATED_ART.find((record) => record.priority === "optional")!;
    const status = resolveArtStatus(optional.slot, optional.variant, {
      file: "/a.png",
      sha256: optional.outdatedSha256,
    });
    expect(status?.state).toBe("optional");
  });

  it("says nothing about ordinary or unused slots", () => {
    expect(resolveArtStatus("hub.portal", "default", old)).toBeNull();
    expect(resolveArtStatus("hub.tour-hero", "default", { file: null })).toBeNull();
  });
});

describe("catalog status", () => {
  it("carries the status and the unused reason to the page", async () => {
    const catalog = await buildThemeCatalog("candy-forest", resolverWith(first.outdatedSha256));
    const slots = new Map(catalog!.slots.map((slot) => [slot.key, slot]));
    const art = first.variant === "pro" ? "proArt" : "defaultArt";
    expect(slots.get(first.slot)?.[art]?.state).toBe("needed");
    expect(slots.get("hub.tour-hero")?.unused).toBeTruthy();
    expect(slots.get("hub.portal")?.unused).toBeNull();
  });

  it("names the slots that show the same file", async () => {
    const catalog = await buildThemeCatalog("candy-forest", resolverWith(null));
    const coach = catalog!.slots.find((slot) => slot.key === "coach.ask-icon")!;
    expect(coach.sharedWith).toContain("hub.pro-benefit-coach");
    for (const key of coach.sharedWith) {
      const paths = (["default", "pro"] as const).map((variant) =>
        resolveAssetVariant(assets[key], variant),
      );
      expect(paths.some((p) => p.mode === "asset")).toBe(true);
    }
  });
});
