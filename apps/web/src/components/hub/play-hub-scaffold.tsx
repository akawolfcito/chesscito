"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { HubSceneShortcut } from "@/components/hub/hub-scene-shortcut";
import { PeonesBalanceChipView } from "@/components/peones/peones-balance-chip";
import { CandyIcon } from "@/components/redesign/candy-icon";
import { hapticTap } from "@/lib/haptics";
import type { PeonesBalanceState } from "@/lib/peones/use-peones-balance";
import { ThemeAssetPicture } from "@/components/themes/theme-asset-picture";

type PlayHubScaffoldProps = {
  isWalletConnected: boolean;
  /** Peones balance, READ BY THE CALLER. The chip used to fetch it itself, which
   *  put a wagmi hook inside this tree and made the scaffold impossible to mount
   *  in a `/dev` probe — so the PLAY hub had zero visual coverage. */
  peones: PeonesBalanceState;
  /** The client-owned Daily trigger. Composition keeps this scaffold free of
   *  wagmi/localStorage hooks and preserves the provider-less `/dev` fixture. */
  dailySlot: ReactNode;
  /** Client-owned Inbox chip. Optional so the `/dev` fixture and every
   *  existing caller keep working without one. Same slot pattern, same
   *  reason: `InboxChip` calls `useAccount()`. */
  inboxSlot?: ReactNode;
  onPeonesRefetch: () => void;
  onConnectTap: () => void;
  onCoachTap: () => void;
  onShopTap: () => void;
  onBadgesTap: () => void;
  onTrophiesTap: () => void;
  onLeadersTap: () => void;
  onArenaPress: () => void;
  /** Opens the settings sheet, which now holds the language picker (as in LEARN). */
  onSettingsTap: () => void;
};

export function PlayHubScaffold({
  isWalletConnected,
  peones,
  dailySlot,
  inboxSlot,
  onPeonesRefetch,
  onConnectTap,
  onCoachTap,
  onShopTap,
  onBadgesTap,
  onTrophiesTap,
  onLeadersTap,
  onArenaPress,
  onSettingsTap,
}: PlayHubScaffoldProps) {
  const tHud = useTranslations("HUD_COPY");
  const tPlay = useTranslations("PLAY_HUB_COPY");
  const tShortcuts = useTranslations("HUB_LITE_COPY");

  return (
    <section
      className="hub-scaffold play-hub-scaffold hub-home-scaffold"
      aria-label={tPlay("rootAriaLabel")}
    >
      <header className="hub-scaffold-hud">
        <div className="hub-scaffold-hud-top hub-home-hud">
          {/* Same header as LEARN (2026-12-07): wallet and balance on the left,
              the access icons and the settings gear on the right. */}
          <div className="hub-scaffold-hud-left hub-home-hud-left">
            {!isWalletConnected ? (
              <button
                type="button"
                onClick={onConnectTap}
                aria-label={tHud("connectAriaLabel")}
                className="learn-hub-wallet"
              >
                <CandyIcon name="wallet" className="candy-tray-pill-icon candy-tray-pill-icon--floating" />
                <span>{tHud("connectLabel")}</span>
              </button>
            ) : (
              <PeonesBalanceChipView
                state={peones}
                onRefetch={onPeonesRefetch}
                surface="hub"
                showRecharge
              />
            )}
          </div>
          {/* ACCESS cluster (founder direction, 2026-08-30).
              The header holds two semantic zones, and the split is SEMANTIC,
              not mechanical — every element here is tappable, so interactivity
              cannot be what separates them. What separates them is what they
              SAY: the left zone says "this is what you have", this one says
              "this is what you can open". Hairline dividers make the grouping
              deliberate, so it reads as a system instead of as leftovers. */}
          <div className="hub-scaffold-hud-right hub-home-hud-right play-hub-access-cluster">
            {/* Inbox — 2026-08-29. PLAY never had one: `InboxChip` was mounted
                only in the LEARN hub, so notifications simply did not reach
                anyone in PLAY.

                ⛔ A SLOT, not the component, for the same reason as
                `dailySlot`: `InboxChip` calls `useAccount()`, and a wagmi hook
                in this tree throws `WagmiProviderNotFoundError` in every /dev
                probe and scaffold test. Mirrors hub-lite-scaffold.tsx.

                ⛔ The bell is NEWS; the gift beside it is a MECHANIC. They
                share an art register and sit adjacent on purpose, but they are
                not interchangeable: the gift is the Daily and is tapped to
                claim, the bell is read. */}
            {inboxSlot}
            <div className="play-hub-daily-anchor" data-tour-target="daily">
              {dailySlot}
            </div>
            <button
              type="button"
              className="learn-hub-settings"
              aria-label={tShortcuts("settingsLink")}
              onClick={onSettingsTap}
            />
          </div>
        </div>
      </header>

      <div className="play-hub-scene">
        <div className="play-hub-brand">
          <ThemeAssetPicture
            slot="hub.learn-scene.title"
            pictureClassName="learn-hub-wordmark"
            alt="Chesscito"
            width={510}
            height={231}
            draggable={false}
          />
        </div>

        <nav className="learn-hub-shortcuts play-hub-shortcuts" aria-label={tPlay("actionsAriaLabel")}>
          <div className="learn-hub-shortcut-rail">
            <HubSceneShortcut art="coach" label={tPlay("coachLabel")} ariaLabel={tHud("coachAriaLabel")} onClick={onCoachTap} />
            <HubSceneShortcut art="leaderboard" label={tShortcuts("leaderboardLink")} onClick={onLeadersTap} />
          </div>
          <div className="learn-hub-shortcut-rail">
            <HubSceneShortcut art="trophies" label={tShortcuts("trophiesLink")} onClick={onTrophiesTap} />
            <HubSceneShortcut art="badges" label={tShortcuts("badgesLink")} onClick={onBadgesTap} />
            <HubSceneShortcut art="shop" label={tPlay("shopLabel")} ariaLabel={tPlay("shopAriaLabel")} onClick={onShopTap} />
          </div>
        </nav>

        <button
          type="button"
          className="play-hub-scene-duel"
          data-testid="play-chess-cta"
          aria-label={tPlay("arenaAriaLabel")}
          onClick={() => {
            hapticTap();
            onArenaPress();
          }}
        >
          <ThemeAssetPicture
            slot="hub.play-scene.play"
            alt=""
            sizes="140px"
            draggable={false}
          />
          <span>{tPlay("arenaLabel")}</span>
        </button>
      </div>
    </section>
  );
}
