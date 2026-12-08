import { afterEach, describe, it, expect, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  PRO_DURATION_DAYS,
  PRO_ITEM_ID,
  PRO_PRICE_USD6,
  SHOP_ITEMS,
  getAvailableShopItems,
  SHOP_TILE_ASSETS,
} from "../shop-catalog";
import { resolveThemeAsset } from "@/lib/themes/resolve-theme-asset";

function findWebRoot(): string {
  let dir = __dirname;
  for (let i = 0; i < 10; i++) {
    const pkg = join(dir, "package.json");
    if (existsSync(pkg)) {
      const content = JSON.parse(readFileSync(pkg, "utf-8"));
      if (content.name === "web") return dir;
    }
    dir = dirname(dir);
  }
  throw new Error("Could not find apps/web root");
}

describe("shop-catalog", () => {
  afterEach(() => vi.unstubAllEnvs());

  // Founder Badge (items 1n/5n) retired 2026-12-08: PRO is the only catalog entry.
  it("lists PRO as the only shop item", () => {
    expect(SHOP_ITEMS.map((i) => i.itemId)).toEqual([PRO_ITEM_ID]);
  });

  it("never offers the retired Founder items, even with the old flag on", () => {
    vi.stubEnv("NEXT_PUBLIC_CHESSCITO_MODE", "play");
    vi.stubEnv("NEXT_PUBLIC_FOUNDER_BADGE_ENABLED", "true");
    const ids = getAvailableShopItems().map((i) => i.itemId);
    expect(ids).not.toContain(1n);
    expect(ids).not.toContain(5n);
  });

  it("publishes Chesscito PRO as itemId 6n at $1.99 (1_990_000 USD6) for a 30-day pass", () => {
    expect(PRO_ITEM_ID).toBe(6n);
    expect(PRO_PRICE_USD6).toBe(1_990_000n);
    expect(PRO_DURATION_DAYS).toBe(30);
  });

  it("includes PRO in SHOP_ITEMS with the 'pro' copy key so the shop sheet can render it", () => {
    const pro = SHOP_ITEMS.find((i) => i.itemId === PRO_ITEM_ID);
    expect(pro).toBeDefined();
    expect(pro?.copyKey).toBe("pro");
  });
});

describe("SHOP_TILE_ASSETS path resolution", () => {
  const PUBLIC = join(findWebRoot(), "public");
  const FORMATS = [".avif", ".webp", ".png"] as const;
  const entries = Object.entries(SHOP_TILE_ASSETS);

  it("declares an icon basename for every ShopCopyKey", () => {
    const expectedKeys = ["pro"];
    expect(entries.map(([key]) => key).sort()).toEqual(expectedKeys.sort());
  });

  it("routes every tile icon through the catalog, never a raw path", () => {
    // The PRO tile used a raw `icon` string, so its art was the one shop
    // image the theme-builder could not replace.
    for (const [, assets] of entries) {
      expect(assets.iconSlot).toBeTruthy();
      expect(assets).not.toHaveProperty("icon");
    }
  });

  it("uses extensionless basenames so the consumer can build image-set() per format", () => {
    for (const [, { iconSlot }] of entries) {
      const basename = resolveThemeAsset(iconSlot, "default");
      expect(basename).toBeTruthy();
      expect(basename).not.toMatch(/\.(png|webp|avif|jpg|jpeg|svg)$/i);
      expect(basename?.startsWith("/art/")).toBe(true);
    }
  });

  for (const [copyKey, { iconSlot }] of entries) {
    const basename = resolveThemeAsset(iconSlot, "default");
    for (const ext of FORMATS) {
      it(`${copyKey} icon resolves to ${basename}${ext}`, () => {
        const full = join(PUBLIC, `${basename}${ext}`);
        expect(existsSync(full)).toBe(true);
      });
    }
  }
});
