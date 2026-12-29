import type { SlotCatalogEntry } from "@/lib/themes/catalog";
import type { VariantArtStatus } from "@/lib/themes/slot-status";

export const CATALOG_VIEWS = [
  { id: "update", label: "Needs new art", hint: "Upload these. Each card leaves the list when its new image is saved." },
  { id: "optional", label: "Your call", hint: "These work as they are. Change them only if you want to." },
  { id: "replaced", label: "Replaced", hint: "Already updated. Undo is here if you need the previous image back." },
  { id: "used", label: "In use", hint: "Everything a player can see today." },
  { id: "unused", label: "Not used", hint: "No player sees these. Skip them, nothing to upload." },
  { id: "all", label: "All", hint: "Every slot in this theme." },
] as const;

export type CatalogView = (typeof CATALOG_VIEWS)[number]["id"];

function artOf(slot: SlotCatalogEntry): VariantArtStatus[] {
  return [slot.defaultArt, slot.proArt].filter((art): art is VariantArtStatus => art !== null);
}

export function slotInView(slot: SlotCatalogEntry, view: CatalogView): boolean {
  const states = artOf(slot).map((art) => art.state);
  switch (view) {
    case "update":
      return states.includes("needed");
    case "optional":
      return states.includes("optional");
    case "replaced":
      return states.includes("replaced");
    case "used":
      return slot.unused === null;
    case "unused":
      return slot.unused !== null;
    case "all":
      return true;
  }
}

/** Most urgent pending variant of a slot; null when none is needed. */
export function slotPriority(slot: SlotCatalogEntry): number | null {
  const priorities = artOf(slot).flatMap((art) =>
    art.state === "needed" && art.priority !== "optional" ? [art.priority] : [],
  );
  return priorities.length ? Math.min(...priorities) : null;
}

/** Images still to upload: variants, not slots, since each one is a file. */
export function countNeeded(slots: SlotCatalogEntry[]): number {
  return slots.flatMap(artOf).filter((art) => art.state === "needed").length;
}

/** The requested view, or the to-do list while there is something to do. */
export function resolveView(raw: unknown, slots: SlotCatalogEntry[]): CatalogView {
  const requested = CATALOG_VIEWS.find((view) => view.id === raw);
  if (requested) return requested.id;
  return countNeeded(slots) > 0 ? "update" : "used";
}

const PRIORITY_TITLES: Record<number, string> = {
  1: "1 · Seen all the time",
  2: "2 · Wolf expressions",
  3: "3 · First impressions and brand",
  4: "4 · Small or occasional",
};

function groupBy(
  slots: SlotCatalogEntry[],
  titleOf: (slot: SlotCatalogEntry) => string,
): [string, SlotCatalogEntry[]][] {
  const groups = new Map<string, SlotCatalogEntry[]>();
  for (const slot of slots) {
    const title = titleOf(slot);
    groups.set(title, [...(groups.get(title) ?? []), slot]);
  }
  return [...groups.entries()];
}

/** The to-do list goes by urgency; every other view by category, the key
 *  prefix before the first dot, in first-seen order. */
export function groupForView(
  slots: SlotCatalogEntry[],
  view: CatalogView,
): [string, SlotCatalogEntry[]][] {
  const visible = slots.filter((slot) => slotInView(slot, view));
  if (view !== "update") return groupBy(visible, (slot) => slot.key.split(".")[0]);
  const byUrgency = [...visible].sort(
    (a, b) => (slotPriority(a) ?? 9) - (slotPriority(b) ?? 9),
  );
  return groupBy(byUrgency, (slot) => PRIORITY_TITLES[slotPriority(slot) ?? 4]);
}
