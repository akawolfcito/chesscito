/**
 * Copies one web-owned image into the landing right after a replace.
 *
 * Some web art is also shown by `apps/landing` (SHARED_LANDING_ASSETS). It
 * used to need `pnpm art:sync-landing` by hand after an upload; the
 * theme-builder now does it for the single image that changed. The script
 * stays as the bulk/CI check.
 *
 * SECURITY CONTRACT: `basename` comes from the registry, and anything outside
 * the closed manifest is ignored, so a caller cannot pick a destination.
 */
import { promises as fs } from "node:fs";
import path from "node:path";

import { resolveAppRoot } from "./asset-roots";
import { SHARED_LANDING_ASSETS } from "./shared-landing-assets";
import type { AppRoot } from "./theme-registry";

const EXTENSIONS = ["png", "webp", "avif"] as const;

export type LandingMirrorResult =
  | { ok: true; files: string[] }
  | { ok: false; error: string };

/** Null when the landing does not show this image. */
export async function mirrorToLanding(
  basename: string,
  resolveRoot: (root: AppRoot) => string = resolveAppRoot,
): Promise<LandingMirrorResult | null> {
  if (!SHARED_LANDING_ASSETS.includes(basename)) return null;
  const files: string[] = [];
  try {
    for (const extension of EXTENSIONS) {
      const relative = `${basename.replace(/^\//, "")}.${extension}`;
      const destination = path.join(resolveRoot("landing"), "public", relative);
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.copyFile(path.join(resolveRoot("web"), "public", relative), destination);
      files.push(`landing/public/${relative}`);
    }
    return { ok: true, files };
  } catch (error) {
    return { ok: false, error: `landing copy failed: ${String(error)}` };
  }
}
