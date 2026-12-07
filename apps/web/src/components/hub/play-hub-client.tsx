"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "@/i18n/navigation";
import { PlayHubScaffold } from "@/components/hub/play-hub-scaffold";
import { HubDailyTile } from "@/components/hub/hub-daily-tile";
import { HubSettingsSheet } from "@/components/hub/hub-settings-sheet";
import { isInboxEnabled } from "@/lib/feature-flags";
import { InboxChip } from "@/components/inbox/inbox-chip";
import { usePlayHubData } from "@/components/hub/use-play-hub-data";
import type { HubInitialSheet } from "@/components/hub/hub-scaffold-client";
import { useConnectWallet } from "@/lib/wallet/use-connect-wallet";
import { useProSheetState } from "@/lib/pro/use-pro-sheet-state";
import {
  proDisplayState,
  useProEntitlement,
} from "@/lib/pro/use-is-pro-active";
import { useShopSheetState } from "@/lib/shop/use-shop-sheet-state";
import { usePeonesBalance } from "@/lib/peones/use-peones-balance";
import { track } from "@/lib/telemetry";
import { getDailyProgress, type DailyProgress } from "@/lib/daily/progress";
import { subscribeToDailyProgressChanges } from "@/lib/daily/events";

const ProSheet = dynamic(
  () => import("@/components/pro/pro-sheet").then((module) => module.ProSheet),
  { ssr: false },
);
const ShopSheet = dynamic(
  () => import("@/components/exercises/shop-sheet").then((module) => module.ShopSheet),
  { ssr: false },
);
const PurchaseConfirmSheet = dynamic(
  () =>
    import("@/components/exercises/purchase-confirm-sheet").then(
      (module) => module.PurchaseConfirmSheet,
    ),
  { ssr: false },
);
const PlayBadgesSheet = dynamic(
  () => import("@/components/play/play-badges-sheet").then((module) => module.PlayBadgesSheet),
  { ssr: false },
);
const PlayLeadersSheet = dynamic(
  () => import("@/components/play/play-leaders-sheet").then((module) => module.PlayLeadersSheet),
  { ssr: false },
);
const TrophiesSheet = dynamic(
  () => import("@/components/exercises/trophies-sheet").then((module) => module.TrophiesSheet),
  { ssr: false },
);

export function PlayHubClient({
  initialSheet,
}: {
  initialSheet?: HubInitialSheet;
}) {
  const router = useRouter();
  const { address, isConnected } = usePlayHubData();
  const { connectWallet } = useConnectWallet();
  // The scaffold is presentational: every wallet read happens here, so the
  // scaffold stays mountable in a /dev probe (and photographable).
  const peones = usePeonesBalance();
  const proSheet = useProSheetState({ deferStatusUntilOpen: true });
  const entitlement = useProEntitlement();
  const shopSheet = useShopSheetState({
    onSelectProItem: proSheet.openSheet,
  });
  const initialSheetOpenedRef = useRef(false);
  const pro = proDisplayState(entitlement);
  const [dailyProgress, setDailyProgress] = useState<DailyProgress | null>(null);
  const [collection, setCollection] = useState<"badges" | "trophies" | "leaders" | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    const refresh = () => setDailyProgress(getDailyProgress());
    refresh();
    return subscribeToDailyProgressChanges(refresh);
  }, []);

  useEffect(() => {
    if (!initialSheet || initialSheetOpenedRef.current) return;
    initialSheetOpenedRef.current = true;
    if (initialSheet === "pro") proSheet.openSheet();
    if (initialSheet === "shop") shopSheet.openSheet();
    if (initialSheet === "badges") setCollection("badges");
    if (initialSheet === "trophies") router.push("/trophies");
  }, [initialSheet, proSheet, router, shopSheet]);

  useEffect(() => {
    track("play_hub_view", { wallet_connected: isConnected });
  }, [isConnected]);

  const handleArenaPress = useCallback(() => {
    track("play_hub_arena_tap");
    router.push("/arena?fresh=1");
  }, [router]);

  function closeCollection(open: boolean) {
    if (!open) setCollection(null);
  }

  return (
    <>
      <PlayHubScaffold
        isWalletConnected={isConnected}
        peones={peones.state}
        dailySlot={<HubDailyTile variant="corner-icon" cornerIconSlot="hub.learn-scene.gift" />}
        inboxSlot={isInboxEnabled() ? <InboxChip /> : undefined}
        onPeonesRefetch={() => void peones.refetch()}
        onConnectTap={() => {
          track("play_hub_connect_tap");
          connectWallet();
        }}
        onCoachTap={() => {
          // The Coach opens the room instead of selling the door. The journal
          // was never PRO-gated — /coach/history renders for any connected
          // wallet — so the paywall here only guaranteed that a player who
          // never bought PRO never learned the analysis existed. The sale now
          // lives inside, behind the player's own matches. `pro_active` stays
          // on the event: it is how we count free players entering.
          track("play_hub_coach_tap", { pro_active: pro.active });
          router.push("/coach/history");
        }}
        onShopTap={() => {
          track("play_hub_shop_tap", { wallet_connected: Boolean(address) });
          shopSheet.openSheet();
        }}
        onBadgesTap={() => setCollection("badges")}
        onTrophiesTap={() => setCollection("trophies")}
        onLeadersTap={() => setCollection("leaders")}
        onArenaPress={handleArenaPress}
        onSettingsTap={() => setSettingsOpen(true)}
      />
      <ProSheet {...proSheet.sheetProps} />
      <ShopSheet {...shopSheet.sheetProps} />
      <PurchaseConfirmSheet {...shopSheet.confirmProps} />
      <PlayBadgesSheet open={collection === "badges"} onOpenChange={closeCollection} />
      <TrophiesSheet open={collection === "trophies"} onOpenChange={closeCollection} showTrigger={false} />
      <PlayLeadersSheet open={collection === "leaders"} onOpenChange={closeCollection} />
      <HubSettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
    </>
  );
}
