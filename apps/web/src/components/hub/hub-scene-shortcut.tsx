"use client";

import { useThemeBackground } from "@/lib/themes/use-theme-background";
import type { ThemeAssetKey } from "@/lib/themes/theme-registry";

const SHORTCUT_ART = {
  coach: "hub.scene-coach",
  labyrinths: "hub.learn-scene.labyrinths",
  minigames: "hub.learn-scene.minigames",
  trophies: "hub.learn-scene.trophies",
  badges: "hub.learn-scene.badges",
  shop: "hub.learn-scene.shop",
  focus: "hub.learn-scene.focus",
  leaderboard: "hub.learn-scene.leaderboard",
} as const satisfies Record<string, ThemeAssetKey>;

export function HubSceneShortcut({ art, label, ariaLabel, onClick, expanded, controls }: {
  art: keyof typeof SHORTCUT_ART;
  label: string;
  ariaLabel?: string;
  onClick: () => void;
  expanded?: boolean;
  controls?: string;
}) {
  const backgroundImage = useThemeBackground(SHORTCUT_ART[art]);
  return (
    <button
      type="button"
      className="learn-hub-shortcut"
      data-art={art}
      style={{ backgroundImage }}
      aria-label={ariaLabel}
      onClick={onClick}
      aria-expanded={expanded}
      aria-controls={controls}
    >
      <span>{label}</span>
    </button>
  );
}
