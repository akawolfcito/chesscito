"use client";

import { IS_LOCAL_LEARN } from "@/lib/runtime-platform";
import { useId, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { CandyIcon } from "@/components/redesign/candy-icon";
import { LanguageChip } from "@/components/hub/language-chip";
import { AppModeSwitch } from "@/components/hub/app-mode-switch";
import { PeonesBalanceChipView } from "@/components/peones/peones-balance-chip";
import type { PeonesBalanceState } from "@/lib/peones/use-peones-balance";
import type { RewardTile } from "@/components/kingdom/reward-column";
import { LearnPathEntry } from "@/components/hub/learn-path-entry";
import {
  ChallengeCard,
  type ChallengeCardSeasonPass,
} from "@/components/hub/challenge-card";
import type { ContentLoopAction } from "@/lib/hub/content-loop";
import { toCtaSlotPresentation } from "@/lib/hub/cta-slot";
import type { ChallengeProgressView } from "@/lib/season-pass/focus-days";
import type {
  HubFocusPassport,
  SeasonChallengeMeta,
} from "@/components/hub/use-hub-data";
import { ThemeAssetPicture } from "@/components/themes/theme-asset-picture";
import { useThemeBackground } from "@/lib/themes/use-theme-background";
import type { ThemeAssetKey } from "@/lib/themes/theme-registry";
import { hapticTap } from "@/lib/haptics";

const LEARN_SHORTCUT_ART = {
  labyrinths: "hub.learn-scene.labyrinths",
  minigames: "hub.learn-scene.minigames",
  trophies: "hub.learn-scene.trophies",
  badges: "hub.learn-scene.badges",
  shop: "hub.learn-scene.shop",
  focus: "hub.learn-scene.focus",
  leaderboard: "hub.learn-scene.leaderboard",
} as const satisfies Record<string, ThemeAssetKey>;

export type HubLiteScaffoldProps = {
  // ── HUD ──
  isWalletConnected: boolean;
  /** Peones balance, READ BY THE CONTAINER. The chip used to fetch it itself,
   *  which smuggled a wagmi hook into this "no hooks here" tree and made the
   *  scaffold impossible to mount in a `/dev` probe. */
  peones: PeonesBalanceState;
  onPeonesRefetch: () => void;
  /** null when already connected (Connect chip hides). */
  onConnectTap: (() => void) | null;
  // ── 21-Day Mind Challenge card ──
  focusPassport: HubFocusPassport;
  challenge: SeasonChallengeMeta;
  seasonPass: ChallengeCardSeasonPass;
  /** Focus Days state, assembled by the container. Told, not derived. */
  progress: ChallengeProgressView;
  /** null when the pass is active (no purchase CTA). */
  onJoinChallenge: (() => void) | null;
  /** The daily affordance, BUILT BY THE CONTAINER (mirrors PlayHubScaffold).
   *  The scaffold owns the anchor — its `data-tour-target` and pending pulse —
   *  but not the tile: `HubDailyTile` calls `useAccount()`, and mounting it
   *  here made the whole scaffold unrenderable without a wagmi provider. */
  dailySlot: ReactNode;
  /** Tapping the flame/streak block opens today's Daily. The container routes
   *  it to the SAME instance it put in `dailySlot`; from here it is only
   *  "not the training CTA". */
  onPassportTap: () => void;
  /** Live shields balance for the card's stat chip. Optional: `/dev` probes
   *  mount the scaffold without a wallet and must not fake a count. */
  shields?: { count: number };
  // ── Start Focus (primary daily action) ──
  primaryFocus: {
    /** Navigates. Receives the slot's destination as an ARGUMENT: the adapter
     *  above owns routing (including the `daily-pending` legacy exception), and
     *  a `() => void` here is how that ownership leaks back down. */
    onPress: (destination: string) => void;
    /** The next-best-action. `null` = pre-hydration → the slot renders a status,
     *  never a button: a button before hydration promises a destination nobody
     *  has computed yet. */
    contentLoop: ContentLoopAction | null;
    isHydrated: boolean;
  };
  /** Mini-games (Early Access), BUILT BY THE CONTAINER. A node rather than
   *  props for the same reason `dailySlot` is one: the container owns the
   *  rotation, the player's bests and the telemetry, and this scaffold must
   *  stay mountable without any of them. Null renders no section at all. */
  miniGamesSlot?: ReactNode;
  /** The Inbox chip, BUILT BY THE CONTAINER. A node for the same reason
   *  `dailySlot` is one: it reads the wallet, and this scaffold must stay
   *  mountable without a wagmi provider. Omitted renders no chip at all. */
  inboxSlot?: ReactNode;
  privacySlot?: ReactNode;
  identitySlot?: ReactNode;
  shortcuts?: {
    labyrinths: () => void;
    minigames: () => void;
    focus: () => void;
    badges: () => void;
    trophies: () => void;
    shop?: () => void;
    leaderboard?: () => void;
    settings: () => void;
  };
  focusOpen?: boolean;
  // ── Exercise path (ONE entry; formerly the horizontal piece roster) ──
  /** Still the roster's array. `LearnPathEntry` reads it only to count how many
   *  pieces are mastered — the tiles' own `onTap` handlers are no longer wired
   *  from this surface, and that is deliberate: six destinations under the
   *  Mini-games rail is what made the home unreadable. */
  rewardTiles: RewardTile[];
  /** Opens the exercise path. The CONTAINER owns where that lands (it resolves
   *  the player's primary piece through the content loop) — this scaffold only
   *  knows "not the Mini-games rail, not the daily". */
  onOpenExercisePath: () => void;
  /** Re-launches the intro mini-tour from the Focus Passport `?`. Optional so
   *  the scaffold still mounts in `/dev` probes that don't wire the tour. */
  onReplayTour?: () => void;
  /** Strip mode for the Focus Passport — see `ChallengeCard.compact`. */
  compactPassport?: boolean;
  /** UTC "YYYY-MM-DD" anchoring the weekly row. Forwarded to `ChallengeCard`,
   *  which defaults to `todayUtc()` when omitted — production omits it.
   *
   *  ⚠️ Fixtures that get SCREENSHOTTED must pin it. Left on the real clock,
   *  the "today" column advances at UTC midnight and every baseline of this
   *  scaffold goes red on its own: that is exactly how the four
   *  `vr18-learn-hub-*` baselines rotted (recorded Aug 8 UTC, read back on
   *  Aug 9 UTC) with no code change behind it. */
  today?: string;
  /** Effective PRO subscriber flag from the global entitlement decision. */
  isPro: boolean;
  /** Opens the account surface. Routes to /exercises?sheet=account (the
   *  account sheet lives there) — the hub has no account sheet of its own. */
  onAccountTap: () => void;
};

/** Chesscito Learn hub presenter — habit-first vertical stack (spec
 *  lite-hub-redesign.md). Single-screen-first at 390px: the Start Focus CTA and
 *  the challenge-card primary CTA stay above the fold (P1-A).
 *
 *  THE SURFACE HIERARCHY, top to bottom and in priority order (2026-08-19):
 *    1. season pass / daily  — the habit
 *    2. Mini-games           — one entry, its own surface
 *    3. Exercises            — one entry, the piece training path
 *  Two destinations, one door each. The six-tile roster that used to close the
 *  page was a third navigation competing with the second; see `LearnPathEntry`.
 *
 *  Composes existing leaves (LanguageChip, HubDailyTile corner-icon,
 *  ChallengeCard, LearnPathEntry) — no data/hooks here; the container hydrates
 *  and passes props. */
export function HubLiteScaffold({
  isWalletConnected,
  peones,
  onPeonesRefetch,
  onConnectTap,
  focusPassport,
  challenge,
  seasonPass,
  progress,
  onJoinChallenge,
  dailySlot,
  onPassportTap,
  shields,
  primaryFocus,
  miniGamesSlot,
  inboxSlot,
  privacySlot,
  identitySlot,
  shortcuts,
  focusOpen,
  rewardTiles,
  onOpenExercisePath,
  onReplayTour,
  compactPassport = false,
  today,
}: HubLiteScaffoldProps) {
  const t = useTranslations("HUB_LITE_COPY");
  const tHud = useTranslations("HUD_COPY");
  const focusPassportId = useId();
  const exercisesEntry = (
    <div className={shortcuts ? "learn-hub-exercises" : "hub-scaffold-cta-row play-hub-cta-row"}>
      <button
        type="button"
        className={shortcuts ? "learn-hub-exercises-button" : "play-chess-cta"}
        data-testid="learn-exercises-cta"
        data-tour-target="rook"
        aria-label={t("exercisesEntryAriaLabel")}
        onClick={() => {
          hapticTap();
          onOpenExercisePath();
        }}
      >
        {!shortcuts && (
          <ThemeAssetPicture
            slot="hub.learn-entry"
            pictureClassName="play-chess-cta-icon"
            pictureProps={{ "aria-hidden": true }}
            alt=""
            draggable={false}
          />
        )}
        <span>{t("exercisesTileLabel")}</span>
      </button>
    </div>
  );

  const challengeCard = (
    <ChallengeCard
      compact={compactPassport}
      focusPassport={focusPassport}
      challenge={challenge}
      seasonPass={seasonPass}
      progress={progress}
      onJoinChallenge={onJoinChallenge}
      shields={shields}
      today={today}
      // Tapping the flame/streak block opens today's Daily, same as the
      // corner gift, through the SAME mounted HubDailyTile — the container
      // owns that instance and wires both. The primary CTA intentionally
      // keeps its piece-specific Exercises route.
      onPassportTap={onPassportTap}
      onFocusTap={primaryFocus.onPress}
      // Hydration — not the variant — decides whether the slot may be a
      // button. `view-progress` fires both when the catalog is genuinely
      // empty and while it is still loading; treating "I don't know yet"
      // and "I know, and there's nothing" alike is what produced a
      // confident button over unloaded data.
      ctaSlot={
        !shortcuts && primaryFocus.isHydrated && primaryFocus.contentLoop
          ? toCtaSlotPresentation(primaryFocus.contentLoop)
          : null
      }
      onReplayTour={onReplayTour}
    />
  );

  const header = (
    <header className="hub-lite-hud hub-home-hud">
      <div className="hub-lite-hud-left hub-home-hud-left">
        {identitySlot}
        {/* ⛔ The trophy pill left this row (2026-08-30), exactly as it left
            PLAY's: it is the FIRST thing a newcomer reads and for almost
            everyone it said `0` — a scoreboard of nothing, before they have
            done anything. 434 of 443 wallets play a single day, so `0` is not
            a rare state, it is the common one. */}
        {/* Peones balance + recharge rail (self-contained: taps open the
            Chesito Card → Get Peones). The green "+" advertises recharge.
            Hidden for guests by the chip. */}
        {isWalletConnected ? (
          <PeonesBalanceChipView
            state={peones}
            onRefetch={onPeonesRefetch}
            surface="hub"
            showRecharge
          />
        ) : null}
      </div>
      {/* ACCESS cluster — the SAME two-zone header PLAY landed on. The split
          is semantic, not mechanical: everything here is tappable, so
          interactivity cannot be what separates the zones. Left says "this is
          what you have", right says "this is what you can open". Hairline
          dividers make it read as one deliberate group. */}
      <div className="hub-lite-hud-right hub-home-hud-right play-hub-access-cluster">
        {/* Account entry (circular avatar chip) is intentionally hidden on
            the Learn hub header — account access lives on /exercises.
            `onAccountTap`/`isPro` stay in the props API for the container
            but are not rendered here. */}
        {!isWalletConnected && onConnectTap ? (
          <button
            type="button"
            onClick={onConnectTap}
            aria-label={tHud("connectAriaLabel")}
            className="candy-tray-pill hub-hud-pill"
          >
            <CandyIcon
              name="wallet"
              className="candy-tray-pill-icon candy-tray-pill-icon--floating"
            />
            <span>{tHud("connectLabel")}</span>
          </button>
        ) : null}
        <LanguageChip variant={shortcuts ? "segmented" : "bare"} />
        {/* Inbox — a SLOT, not the component. `InboxChip` calls `useAccount()`
            and a wagmi hook in this tree throws in every `/dev` probe and
            scaffold test.

            ⛔ The bell is NEWS; the gift beside it is a MECHANIC. */}
        {inboxSlot}
        {/* Daily gift = corner-icon trigger (P1-B); opens the same daily sheet.
            `data-tour-target` is what the Hub Tour measures its spotlight
            against — the wrapper, not the tile, so the ring survives the
            tile swapping its own root between variants.

            The pulse is the tour's last word: once it ends, nothing else on
            the hub points at the daily, and the tour no longer spends a step
            on Start Focus. It runs only while the daily is actually pending —
            a solved daily that keeps pulsing is a nag, not a cue. */}
        <div
          className={`hub-lite-daily-anchor${
            !focusPassport.isLoading && !focusPassport.todayDone
              ? " is-pending"
              : ""
          }`}
          data-tour-target="daily"
        >
          {dailySlot}
        </div>
        {shortcuts && (
          <button
            type="button"
            className="learn-hub-settings"
            aria-label={t("settingsLink")}
            onClick={shortcuts.settings}
          />
        )}
      </div>
    </header>
  );

  return (
    <section
      className={`hub-lite-scaffold hub-home-scaffold${shortcuts ? " learn-hub-redesign" : ""}`}
      aria-label={t("rootAriaLabel")}
    >
      {shortcuts ? (
        <div className="learn-hub-stage">
          {header}
          <div className="learn-hub-scene">
            <ThemeAssetPicture
              pictureClassName="learn-hub-wordmark"
              slot="hub.learn-scene.title"
              width={510}
              height={231}
              alt="Chesscito"
              draggable={false}
            />
            <div className="learn-hub-avatar" aria-hidden="true" />
            <nav className="learn-hub-shortcuts" aria-label={t("shortcutsLabel")}>
              <div className="learn-hub-shortcut-rail">
                <LearnHubShortcut art="labyrinths" label={t("labyrinthsLink")} onClick={shortcuts.labyrinths} />
                <LearnHubShortcut art="minigames" label={t("miniGamesLink")} onClick={shortcuts.minigames} />
                {shortcuts.leaderboard && (
                  <LearnHubShortcut art="leaderboard" label={t("leaderboardLink")} onClick={shortcuts.leaderboard} />
                )}
              </div>
              <div className="learn-hub-shortcut-rail">
                <LearnHubShortcut art="trophies" label={t("trophiesLink")} onClick={shortcuts.trophies} />
                <LearnHubShortcut art="badges" label={t("badgesLink")} onClick={shortcuts.badges} />
                {shortcuts.shop && <LearnHubShortcut art="shop" label={t("shopLink")} onClick={shortcuts.shop} />}
                <div className="learn-hub-focus-anchor">
                  <LearnHubShortcut
                    art="focus"
                    label={t("focusLink")}
                    onClick={shortcuts.focus}
                    expanded={Boolean(focusOpen)}
                    controls={focusOpen ? focusPassportId : undefined}
                  />
                  {focusOpen && (
                    <div className="learn-hub-focus-popover" id={focusPassportId}>
                      {challengeCard}
                    </div>
                  )}
                </div>
              </div>
            </nav>
            {exercisesEntry}
          </div>
        </div>
      ) : (
        <>
          {header}
          <div className="hub-lite-mascot">
            {/* eslint-disable-next-line jsx-a11y/aria-unsupported-elements */}
            <ThemeAssetPicture
              slot="brand.title"
              pictureClassName="hub-lite-title"
              alt="Chesscito"
              sizes="(max-width: 352px) 141px, (max-width: 417px) 40vw, 167px"
              draggable={false}
            />
            {/* eslint-disable-next-line jsx-a11y/aria-unsupported-elements */}
            <ThemeAssetPicture
              slot="hub.avatar-lite"
              pictureClassName="hub-lite-avatar"
              alt=""
              aria-hidden="true"
              sizes="(max-width: 337px) 101px, (max-width: 377px) 30vw, 113px"
              draggable={false}
            />
            {!IS_LOCAL_LEARN && <AppModeSwitch activeMode="learn" />}
          </div>
          {exercisesEntry}
        </>
      )}
      {!shortcuts && <div className="hub-lite-challenge-anchor">{challengeCard}</div>}

      {(!shortcuts || miniGamesSlot || privacySlot) && (
        <section
          className="hub-lite-path-rail"
          aria-label={t("pathRailAriaLabel")}
        >
          {!shortcuts && <h2 className="hub-lite-path-rail-label">{t("pathRailLabel")}</h2>}
          <div className="hub-lite-path-rail-grid">
            {miniGamesSlot}
            {privacySlot}
          </div>
        </section>
      )}

    </section>
  );
}

function LearnHubShortcut({ art, label, onClick, expanded, controls }: {
  art: keyof typeof LEARN_SHORTCUT_ART;
  label: string;
  onClick: () => void;
  expanded?: boolean;
  controls?: string;
}) {
  const backgroundImage = useThemeBackground(LEARN_SHORTCUT_ART[art]);
  return (
    <button
      type="button"
      className="learn-hub-shortcut"
      data-art={art}
      style={{ backgroundImage }}
      onClick={onClick}
      aria-expanded={expanded}
      aria-controls={controls}
    >
      <span>{label}</span>
    </button>
  );
}
