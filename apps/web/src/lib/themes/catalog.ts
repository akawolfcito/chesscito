/**
 * Theme art catalog — server-side model behind `/dev/theme-builder`.
 *
 * Resolves each registered theme slot into a shape the catalog page can
 * render: the actual file on disk (probing the AVIF/WebP/PNG triplet),
 * its real dimensions, and whether the PRO variant reuses `default`.
 *
 * The orchestration (`buildThemeCatalog`) is pure — it takes an
 * `AssetResolver`, so it is testable without touching the filesystem.
 * The production resolver (`fsAssetResolver`) does the fs + sharp IO and
 * is only imported from server components. Dev-tool only.
 */
import {
  THEMES,
  THEME_SLOT_SURFACES,
  type AppRoot,
  type SingleFileFormat,
  type ThemeAssetKey,
  type ThemeAssetVariant,
  type ThemeSlotSurface,
} from "./theme-registry";
import { resolveAssetVariant, type ResolvedVariant } from "./asset-variant";
import type { ResponsiveFamilyState } from "./responsive-asset-audit";
import {
  resolveArtStatus,
  UNUSED_SLOTS,
  type VariantArtStatus,
} from "./slot-status";

/** Image formats that make up a static asset triplet, in probe order. */
const TRIPLET_EXTENSIONS = ["png", "webp", "avif"] as const;
/** Every container the catalog can report — the triplet plus the fixed
 *  extensions a single-file slot may declare. */
export type AssetFormat = (typeof TRIPLET_EXTENSIONS)[number] | SingleFileFormat;

/** What a resolver reports for a single basename. */
export type ResolvedFile = {
  /** Absolute-from-public file with extension, or null when nothing on disk. */
  file: string | null;
  width: number | null;
  height: number | null;
  format: AssetFormat | null;
  /** Last-modified epoch ms of the resolved file — used as a cache-buster
   *  (`?v=<mtime>`) so a replaced image actually reloads in the browser.
   *  null when nothing is on disk. */
  mtime: number | null;
  /** Size on disk. The only evidence a file exists for a container sharp
   *  cannot decode: an .ico resolves with null dimensions, and without this
   *  the catalog cannot tell "no dimensions" from "no file". */
  bytes: number | null;
  /** Content hash, only computed for variants with an outdated-art record. */
  sha256?: string | null;
  /** True when a one-level undo backup exists for this basename, so the
   *  catalog can enable the "Undo" control. */
  hasBackup: boolean;
  /** Complete responsive-family health when this slot has a profile. */
  familyState?: ResponsiveFamilyState;
  familyIssues?: ResponsiveFamilyState[];
};

/** Resolves a basename (no extension) to its on-disk file + dimensions.
 *  `root` says which app's `public/` to probe — a basename alone is ambiguous
 *  now that some slots live in `apps/landing`. */
export type AssetResolver = (
  basename: string,
  context?: {
    key: ThemeAssetKey;
    variant: ThemeAssetVariant;
    root: AppRoot;
    /** Present when the slot is a single file — probe only this extension. */
    format?: SingleFileFormat;
  },
) => Promise<ResolvedFile>;

/** A resolved asset for one variant, carrying its declared basename. */
export type ResolvedAsset = ResolvedFile & { basename: string };

export type SlotCatalogEntry = {
  key: ThemeAssetKey;
  surface: ThemeSlotSurface;
  /** App that owns the file — always resolved, `web` when undeclared. */
  root: AppRoot;
  usedIn: string[];
  /** null when DEFAULT is in none mode. */
  default: ResolvedAsset | null;
  /** null when PRO is in inherit or none mode. */
  pro: ResolvedAsset | null;
  defaultMode: ResolvedVariant["mode"];
  proMode: ResolvedVariant["mode"];
  defaultHasBackup: boolean;
  proHasBackup: boolean;
  proReusesDefault: boolean;
  /** True when the slot has NO default — a PRO-only overlay (gold frame, crown):
   *  free users see nothing, PRO users get `pro`. */
  proOnly: boolean;
  /** Deprecation reason when the slot is stale, else null. */
  deprecated: string | null;
  /** Fixed extension when this slot is one file; null for a triplet. */
  format: SingleFileFormat | null;
  /** Slot this one is generated from; null when independently editable. */
  derivedFrom: ThemeAssetKey | null;
  /** Slots generated FROM this one — the inverse of `derivedFrom`, computed
   *  from those links rather than declared, so a new derived slot appears on
   *  its master without a second list to keep in sync. Empty for most slots. */
  derivedBy: ThemeAssetKey[];
  /** Whether each variant still needs new art; null when nothing is pending. */
  defaultArt: VariantArtStatus | null;
  proArt: VariantArtStatus | null;
  /** Why no player sees this slot, or null when it is in use. */
  unused: string | null;
  /** Other slots showing the very same file: one replace changes them all. */
  sharedWith: ThemeAssetKey[];
};

export type ThemeCatalog = {
  id: string;
  name: string;
  slots: SlotCatalogEntry[];
};

async function resolveVariant(
  basename: string,
  resolve: AssetResolver,
  context: {
    key: ThemeAssetKey;
    variant: ThemeAssetVariant;
    root: AppRoot;
    format?: SingleFileFormat;
  },
): Promise<ResolvedAsset> {
  const resolved = await resolve(basename, context);
  return { basename, ...resolved };
}

/**
 * Build the catalog for a theme using the given resolver. Pure over its
 * `resolve` dependency — no fs access here. Returns null for an
 * unregistered theme id.
 */
export async function buildThemeCatalog(
  themeId: string,
  resolve: AssetResolver,
): Promise<ThemeCatalog | null> {
  const theme = THEMES[themeId];
  if (!theme) return null;

  const keys = theme.editableSlots ?? Object.keys(theme.assets) as ThemeAssetKey[];
  // Inverse index of the derivedFrom links, built once: which slots does each
  // master regenerate. Sorted so the catalog renders them deterministically.
  const derivedByMaster = new Map<ThemeAssetKey, ThemeAssetKey[]>();
  for (const key of [...keys].sort()) {
    const source = theme.assets[key].derivedFrom;
    if (!source) continue;
    derivedByMaster.set(source, [...(derivedByMaster.get(source) ?? []), key]);
  }

  const slots = await Promise.all(
    keys.map(async (key): Promise<SlotCatalogEntry> => {
      const entry = theme.assets[key];
      const root: AppRoot = entry.root ?? "web";
      const format = entry.format ?? null;
      const defaultVariant = resolveAssetVariant(entry, "default");
      const proVariant = resolveAssetVariant(entry, "pro");
      const def = defaultVariant.mode === "asset"
        ? await resolveVariant(defaultVariant.path, resolve, {
            key,
            variant: "default",
            root,
            ...(format ? { format } : {}),
          })
        : null;
      const pro = proVariant.mode === "asset"
        ? await resolveVariant(proVariant.path, resolve, {
            key,
            variant: "pro",
            root,
            ...(format ? { format } : {}),
          })
        : null;
      return {
        key,
        surface: THEME_SLOT_SURFACES[key],
        root,
        usedIn: entry.usedIn ?? [],
        default: def,
        pro,
        defaultMode: defaultVariant.mode,
        proMode: proVariant.mode,
        defaultHasBackup: def?.hasBackup ?? false,
        proHasBackup: pro?.hasBackup ?? false,
        proReusesDefault: proVariant.mode === "inherit",
        proOnly: defaultVariant.mode === "none" && proVariant.mode === "asset",
        deprecated: entry.deprecated ?? null,
        format,
        derivedFrom: entry.derivedFrom ?? null,
        derivedBy: derivedByMaster.get(key) ?? [],
        defaultArt: resolveArtStatus(key, "default", def),
        proArt: resolveArtStatus(key, "pro", pro),
        unused: UNUSED_SLOTS[key] ?? null,
        sharedWith: [],
      };
    }),
  );

  const slotsByFile = new Map<string, Set<ThemeAssetKey>>();
  const filesOf = (slot: SlotCatalogEntry) =>
    [slot.default, slot.pro].flatMap((asset) =>
      asset ? [`${slot.root}:${asset.basename}`] : [],
    );
  for (const slot of slots) {
    for (const file of filesOf(slot)) {
      slotsByFile.set(file, (slotsByFile.get(file) ?? new Set()).add(slot.key));
    }
  }
  for (const slot of slots) {
    const sharing = new Set(filesOf(slot).flatMap((file) => [...slotsByFile.get(file)!]));
    sharing.delete(slot.key);
    slot.sharedWith = [...sharing].sort();
  }

  return { id: theme.id, name: theme.name, slots };
}

/** Ids of every theme the registry knows — for the catalog theme picker. */
export function listThemeIds(): string[] {
  return Object.keys(THEMES);
}

export type { AppRoot, SingleFileFormat, ThemeAssetKey, ThemeAssetVariant };
export { TRIPLET_EXTENSIONS };
