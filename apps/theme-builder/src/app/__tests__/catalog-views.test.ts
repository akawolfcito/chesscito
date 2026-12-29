import { describe, expect, it } from "vitest";

import type { SlotCatalogEntry } from "@/lib/themes/catalog";
import { countNeeded, groupForView, resolveView, slotInView } from "../catalog-views";

function slot(
  key: string,
  overrides: Partial<Pick<SlotCatalogEntry, "defaultArt" | "proArt" | "unused">> = {},
): SlotCatalogEntry {
  return { key, defaultArt: null, proArt: null, unused: null, ...overrides } as SlotCatalogEntry;
}

const needed = (priority: 1 | 4) => ({ state: "needed", priority, note: "" }) as const;
const slots = [
  slot("hub.portal"),
  slot("coach.ask-icon", { defaultArt: needed(4) }),
  slot("arena.player-you", { defaultArt: needed(1), proArt: needed(1) }),
  slot("shared.close", { defaultArt: { state: "replaced", priority: 2, note: "" } }),
  slot("hub.tour-hero", { unused: "not mounted" }),
];

describe("theme-builder views", () => {
  it("opens on the to-do list only while something is pending", () => {
    expect(resolveView(undefined, slots)).toBe("update");
    expect(resolveView(undefined, [slots[0]])).toBe("used");
    expect(resolveView("nonsense", slots)).toBe("update");
    expect(resolveView("all", slots)).toBe("all");
  });

  it("sorts the to-do list by urgency", () => {
    const keys = groupForView(slots, "update").flatMap(([, group]) => group.map((s) => s.key));
    expect(keys).toEqual(["arena.player-you", "coach.ask-icon"]);
  });

  it("counts images, not slots", () => {
    expect(countNeeded(slots)).toBe(3);
  });

  it("puts every slot in exactly one of used / not used", () => {
    for (const s of slots) {
      expect(slotInView(s, "used")).not.toBe(slotInView(s, "unused"));
    }
    expect(groupForView(slots, "all").flatMap(([, group]) => group)).toHaveLength(slots.length);
  });
});
