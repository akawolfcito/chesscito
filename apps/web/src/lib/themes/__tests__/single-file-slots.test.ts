import { describe, it, expect, vi } from "vitest";
import { buildThemeCatalog, type AssetResolver } from "../catalog";

/** Same stub shape the catalog tests use — orchestration, not fs/sharp IO. */
const okResolver: AssetResolver = vi.fn(async (basename: string) => ({
  file: `${basename}.png`,
  width: 1024,
  height: 1024,
  format: "png" as const,
  mtime: 1_700_000_000_000,
  bytes: 4096,
  hasBackup: false,
}));

/** What the production resolver reports for an .ico: the file is there, but
 *  sharp cannot decode that container, so there are no dimensions to show. */
const undecodableResolver: AssetResolver = vi.fn(async (basename: string) => ({
  file: `${basename}.ico`,
  width: null,
  height: null,
  format: "ico" as const,
  mtime: 1_700_000_000_000,
  bytes: 12_289,
  hasBackup: false,
}));

describe("a file sharp cannot decode", () => {
  it("still reports its size on disk, so the UI need not call it missing", async () => {
    const catalog = await buildThemeCatalog("candy-forest", undecodableResolver);
    const favicon = catalog?.slots.find((s) => s.key === "brand.favicon-ico");
    expect(favicon?.default?.file).toBe("/favicon.ico");
    expect(favicon?.default?.width).toBeNull();
    expect(favicon?.default?.bytes).toBe(12_289);
  });
});

describe("the three brand/social slots", () => {
  it("reports the declared format for a single-file slot", async () => {
    const catalog = await buildThemeCatalog("candy-forest", okResolver);
    const og = catalog?.slots.find((s) => s.key === "landing.og-image");
    expect(og?.format).toBe("jpg");
  });

  it("passes the format down to the resolver so it probes one extension", async () => {
    const seen: { basename: string; format?: string }[] = [];
    const spy: AssetResolver = async (basename, context) => {
      seen.push({ basename, format: context?.format });
      return {
        file: `${basename}.jpg`,
        width: 1200,
        height: 630,
        format: "jpg" as const,
        mtime: 1,
        bytes: 125_277,
        hasBackup: false,
      };
    };
    await buildThemeCatalog("candy-forest", spy);
    const og = seen.find((s) => s.basename === "/og/chesscito-landing");
    expect(og?.format).toBe("jpg");
  });

  it("marks both icon slots as derived from the wolf master", async () => {
    const catalog = await buildThemeCatalog("candy-forest", okResolver);
    const favicon = catalog?.slots.find((s) => s.key === "brand.favicon-ico");
    expect(favicon?.derivedFrom).toBe("brand.favicon");
    const apple = catalog?.slots.find((s) => s.key === "brand.apple-icon");
    expect(apple?.derivedFrom).toBe("brand.favicon");
  });

  it("leaves derivedFrom null for the independently editable OG card", async () => {
    const catalog = await buildThemeCatalog("candy-forest", okResolver);
    const og = catalog?.slots.find((s) => s.key === "landing.og-image");
    expect(og?.derivedFrom).toBeNull();
  });

  it("owns all three files in apps/landing, not apps/web", async () => {
    const catalog = await buildThemeCatalog("candy-forest", okResolver);
    for (const key of ["landing.og-image", "brand.apple-icon", "brand.favicon-ico"] as const) {
      expect(catalog?.slots.find((s) => s.key === key)?.root).toBe("landing");
    }
  });

  it("tells the master which slots it regenerates", async () => {
    const catalog = await buildThemeCatalog("candy-forest", okResolver);
    const wolf = catalog?.slots.find((s) => s.key === "brand.favicon");
    // Derived from the derivedFrom links themselves, so a new derived slot
    // shows up on its master without anyone maintaining a second list.
    expect(wolf?.derivedBy).toEqual([
      "brand.apple-icon",
      "brand.favicon-ico",
      "brand.install-icon",
    ]);
  });

  it("leaves derivedBy empty for a slot nothing is generated from", async () => {
    const catalog = await buildThemeCatalog("candy-forest", okResolver);
    expect(catalog?.slots.find((s) => s.key === "hub.portal")?.derivedBy).toEqual([]);
    expect(catalog?.slots.find((s) => s.key === "landing.og-image")?.derivedBy).toEqual([]);
  });

  it("points the derived icons at what the landing layout actually reads", async () => {
    const catalog = await buildThemeCatalog("candy-forest", okResolver);
    const slots = new Map(catalog?.slots.map((s) => [s.key, s]));
    // These basenames are the metadata paths in apps/landing/src/app/layout.tsx.
    expect(slots.get("brand.favicon-ico")?.default?.basename).toBe("/favicon");
    expect(slots.get("brand.apple-icon")?.default?.basename).toBe("/apple-icon");
    expect(slots.get("landing.og-image")?.default?.basename).toBe("/og/chesscito-landing");
  });
});
