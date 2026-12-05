'use client'

import { CHESSCITO_LITE_MODE } from "@/lib/feature-flags";
import { IS_LOCAL_LEARN } from "@/lib/runtime-platform"
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { CandyIcon } from '@/components/redesign/candy-icon'
import { ThemeAssetPicture } from '@/components/themes/theme-asset-picture'
import { ConfettiBurst } from '@/components/redesign/confetti-burst'
import { HudResourceChip } from '@/components/hud/hud-resource-chip'
import type { PIECE_LABELS } from '@/lib/content/editorial'
import type { SweepResultPresentation } from '@/lib/game/sweep-result-cta'
import { LottieAnimation } from '@/components/ui/lottie-animation'
import {
  CELEBRATION_ACCENT,
  CELEBRATION_STROKE,
} from '@/components/ui/arched-headline'
import { CelebrationStack } from '@/components/ui/celebration-stack'
import { PiecePickerTrigger } from '@/components/exercises/piece-picker-trigger'
import { MissionDetailSheet } from '@/components/exercises/mission-detail-sheet'
import { PinStatusMarker } from '@/components/redesign/pin-status-marker'
import type { TrainingNode } from '@/lib/training/path'
import {
  consequenceMessage,
  type TrainingConsequence,
} from '@/lib/training/consequence'
import { track } from '@/lib/telemetry'

type PieceKey = 'rook' | 'bishop' | 'knight' | 'pawn' | 'queen' | 'king'

type MissionPanelProps = {
  selectedPiece: PieceKey
  /** Unified Piece Sheet (surface redistribution D3): the TORRE chip
   *  no longer opens a local picker — it asks the host to open the
   *  badges sheet, which owns the journey + switch grid. */
  onOpenPieceSheet: () => void
  /** Forwarded to the piece trigger's corner chip — the same "3/8" the hub
   *  tile shows, so the number survives the trip between screens. */
  pieceProgress?: { completed: number; required: number }
  phase: 'ready' | 'success' | 'failure'
  targetLabel: string
  score: string
  board: ReactNode
  exerciseDrawer: ReactNode
  /** Peones balance chip, third slot of the quest tray (2026-07-21).
   *  Passed in rather than mounted here for the same reason as
   *  `exerciseDrawer`: the chip reads the wallet through wagmi, which
   *  throws with no WagmiProvider above it, and this panel is rendered
   *  by /dev probes that deliberately mount none. Optional so those
   *  probes — and Chesscito Lite, which has no Peones surfaces — simply
   *  omit it. */
  balanceChip?: ReactNode
  isReplay: boolean
  contextualAction: ReactNode
  persistentDock: ReactNode
  pieceHint?: string
  /** Curated prompt for the ACTIVE exercise; forwarded to the mission detail
   *  sheet, where it replaces the generic per-piece hint (A1/A7). */
  exercisePrompt?: string
  /** Curated TITLE of the active exercise ("Step by step"). Rendered as the
   *  mission band's tail so the band names the lesson instead of only the
   *  target square. Short and imperative by construction, which is why the
   *  band takes this and not `exercisePrompt` — see `missionTail`. */
  exerciseTitle?: string
  isCapture?: boolean
  /** Live retry-shield count from `readDisplayedShields()`. Rendered
   *  by the persistent shield-chip row inserted between the
   *  mission-detail row and the optional L2 toggle. Pass `0` when
   *  the player has no shields — the chip stays mounted to mirror
   *  /hub canon and avoid layout jumps when the count transitions
   *  0↔1. */
  shieldCount: number
  /** Live consecutive-success streak counter. Surfaces in the WELL
   *  DONE flash (commit 2 of this cluster's polish pass) so the
   *  Shield rescue mechanic gains psychological weight — the user
   *  sees what they're protecting. */
  streakCount?: number
  /** Stars earned on the just-completed exercise (0-3). Drives the
   *  "+N STAR" pill in the WELL DONE flash. Only consumed when
   *  phase === 'success'. */
  lastEarnedStars?: number
  /** Star Sweep live counter, e.g. 2 of 3. PRESENTATION ONLY: the machine
   *  models a plain exercise as a one-target sweep, but printing "1 / 1" on the
   *  56 legacy boards is noise — a counter that never changes teaches nothing.
   *  The host passes this only when the board has more than one goal. */
  sweepCounter?: { collected: number; total: number }
  /** Star Sweep record + replay CTA for the WELL DONE flash. Success-only. */
  sweepResult?: SweepResultPresentation
  onSweepReplay?: () => void
  onSweepCtaShown?: (p: SweepResultPresentation) => void
  /** Integrated per-piece path, forwarded to the mission detail sheet
   *  for its "Now: X" line (surface redistribution D1). */
  trainingPath?: TrainingNode[]
  /** D5 — save-score affordance inside the mission detail sheet.
   *  Forwarded untouched; the host owns gating and busy state. */
  canOfferScoreSave?: boolean
  isSavingScore?: boolean
  /** B2 (Lote 2): off-chain save auto-runs + is free. Forwarded to
   *  MissionDetailSheet, which renders the informative saved state / free
   *  manual retry instead of a green CTA. */
  scoreSaved?: boolean
  saveFailed?: boolean
  onRetrySave?: () => void
  /** Score transparency breakdown. Forwarded to MissionDetailSheet. */
  totalStars?: number
  maxPossibleStars?: number
  /** QA round 2 — on-chain SAVE trio, forwarded untouched. */
  canSaveOnChain?: boolean
  onSaveOnChain?: () => void
  isSavingOnChain?: boolean
  /** Signal from the parent that a dock destination sheet is open.
   *  When true, we close mission-detail so the user never sees it
   *  stacked behind a badge/shop/leaderboard sheet. */
  isDockSheetOpen: boolean
  /** L2 labyrinth layer state. Entry happens via training path node
   *  taps (onLabyrinthSelect); the exit affordance lives in the host's
   *  contextual action row (QA F2 2026-06-11). These two only shape
   *  the mission peek chip label. */
  labyrinthMode?: boolean
  /** Pivot Challenge is a Special Training that is NOT measured in moves, so the
   *  chip must never show the optimal-moves counter. Derived by the host from the
   *  runtime catalog (activePivot), never from an id (B4.2.1). */
  diagonalRunMode?: boolean
  /** The active game is scored by COVERAGE (Knight's Tour, N-Queens), so it has
   *  no destination square and the chip's "Move to {target}" frame does not
   *  apply — `targetLabel` is the whole statement on its own. Distinct from
   *  `diagonalRunMode`, which also suppresses the move counter but DOES name a
   *  square to reach ("Move to h8" is right for it). */
  coverageMode?: boolean
  labyrinthOptimalMoves?: number
  /** Identity of the active labyrinth. Surfaced on the mission chip as
   *  data-* attributes so E2E can pin the rendered board to its catalog
   *  entry (id/title/optimalMoves) without matching bare on-board numbers. */
  labyrinthId?: string
  labyrinthTitle?: string
  /** Tap on an unlocked labyrinth node in the mission detail sheet's
   *  training path. Forwarded down; absent → read-only rail. */
  onLabyrinthSelect?: (labyrinthId: string) => void
  /** Optional slot rendered between the chip row and the board.
   *  Used by the Hub to surface the Daily Tactic card without
   *  pulling daily-feature concerns into this presentational
   *  component. */
  headerSlot?: ReactNode
  /** Optional flanking slots rendered next to the contextual action
   *  pin. Used for compact entry points (Daily Tactic mini, Mini-Arena
   *  bridge) that shouldn't push the board down. */
  actionRowLeft?: ReactNode
  actionRowRight?: ReactNode
  /** Contextual pins that join the centered group alongside
   *  `contextualAction` (e.g. the Peones Hint pin). Founder action-row
   *  composition 2026-06-11: edges = persistent entry points, center =
   *  in-context actions distributed without holes. */
  actionRowCenter?: ReactNode
  /** Sprint 4 commit K — floating overlay anchored to the top-right
   *  of the board zone. Used by the Peones Hint affordance so the
   *  button can grow / shrink across states (idle / loading /
   *  revealed / insufficient / error) WITHOUT pushing the bottom
   *  action row. Wrapper uses pointer-events-none so the slot
   *  itself doesn't intercept board taps; consumers opt back in on
   *  the actual control. */
  floatingActionSlot?: ReactNode
  /** Optional fail-rescue overlay (FailRescueModal). When supplied and
   *  phase === 'failure', PhaseFlash holds open without autodismiss
   *  and mounts the slot below the wolf after 1800ms. When omitted
   *  (no rescue host wired), failure behavior stays byte-identical to
   *  pre-cluster. */
  failureRescueSlot?: ReactNode
  /** Live status line hoisted out of a game board (Diagonal Run) so the
   *  surface shows ONE band instead of two stacked ones — "Move to g1"
   *  sat above "Tap the bishop to begin." until 2026-07-16. When set, the
   *  mission band renders the line beside the target and adopts the
   *  `dr-band` / `dr-band-msg` / `data-phase` hooks the board used to own. */
  missionStatus?: { message: string; phase: string }
  /** Tap-to-continue for the success/failure flash (founder 2026-07-17).
   *  Forwarded to PhaseFlash: when true the overlay holds until the player
   *  taps, and `onFlashContinue` runs the host's deferred advance/retry. The
   *  host arms this only on the paths where it also defers the continuation. */
  awaitTapToContinue?: boolean
  onFlashContinue?: () => void
  /** What the just-finished solve changed in the piece (Paso 1). Forwarded
   *  untouched to PhaseFlash, which shows it on success only. */
  consequence?: TrainingConsequence | null
}

type FlashConfig = { textKey: 'success' | 'failure'; accent: string; stroke: string }

/* Success quotes the shared celebration palette so this overlay and the Daily
   one cannot drift apart. Failure keeps its own accent — rose is the signal
   that the attempt did not land. */
const PHASE_FLASH: Record<MissionPanelProps['phase'], FlashConfig | null> = {
  ready: null,
  success: {
    textKey: 'success',
    accent: CELEBRATION_ACCENT,
    stroke: CELEBRATION_STROKE,
  },
  failure: {
    textKey: 'failure',
    accent: 'rgb(244, 63, 94)', // rose-500
    stroke: CELEBRATION_STROKE,
  },
}

export function PhaseFlash({
  phase,
  failureRescueSlot,
  streakCount,
  lastEarnedStars,
  sweepResult,
  onSweepReplay,
  onSweepCtaShown,
  lessonTitle,
  awaitTap,
  onContinue,
  consequence = null,
}: {
  phase: MissionPanelProps['phase']
  /** Optional failure-only overlay slot. When supplied AND phase ===
   *  'failure', PhaseFlash:
   *    - skips the 1800/2200ms autodismiss timers (modal needs explicit
   *      user action; see spec §3.2 decision 1)
   *    - mounts the slot below the wolf after the 1800ms banner entry
   *      animation finishes (spec §3.1)
   *    - flips the scrim to pointer-events-auto so the modal CTAs are
   *      tappable (background taps still do nothing — decision 2)
   *  Success path and the no-slot failure path stay byte-identical to
   *  pre-cluster behavior. */
  failureRescueSlot?: React.ReactNode
  /** Streak counter for the WELL DONE "STREAK ×N" pill. Only shown
   *  when phase === 'success' AND streakCount >= 2. */
  streakCount?: number
  /** Stars earned on this exercise for the WELL DONE "+N STAR"
   *  pill. Only shown when phase === 'success' AND > 0. */
  lastEarnedStars?: number
  /** Star Sweep record block: YOUR BEST / PERFECT, plus the replay CTA.
   *  Success-only. Absent on boards outside the experiment.
   *  ⛔ Every number here is derived from the BEST, never from the run just
   *  played — the promise is "beat your record", not "fix this attempt". */
  sweepResult?: SweepResultPresentation
  /** Tapping the replay CTA. Required whenever `sweepResult.showReplayCta`. */
  onSweepReplay?: () => void
  /** Fired once per success where the CTA is actually rendered, so
   *  "saw it" can be separated from "chose to come back". */
  onSweepCtaShown?: (p: SweepResultPresentation) => void
  /** Curated title of the just-finished exercise — the lesson line under the
   *  success banner ("You learned: {title}"). Success-only; absent on games
   *  that carry no title. */
  lessonTitle?: string
  /** Tap-to-continue (founder 2026-07-17): when true the overlay does NOT
   *  auto-dismiss — it holds until the player taps, so the celebration/lesson
   *  is never missed. The host arms this on the paths where it also defers the
   *  advance to the tap (success + plain failure); the rescue path ignores it
   *  (its modal already owns the dwell). */
  awaitTap?: boolean
  /** Fired when the player taps a tap-to-continue overlay. The host runs the
   *  deferred continuation (advance / retry) here. Ignored unless awaitTap. */
  onContinue?: () => void
  /** What this solve changed in the piece (Paso 1). Success-only: a failed
   *  attempt moved nothing, and this is the celebration channel. `null` renders
   *  nothing at all, which is the common case and leaves the flash exactly as
   *  it was — announcing progress when none happened is how a surface teaches
   *  the player to stop reading it. */
  consequence?: TrainingConsequence | null
}) {
  const tFlash = useTranslations('PHASE_FLASH_COPY')
  const tConsequence = useTranslations('CONSEQUENCE_COPY')
  const [visible, setVisible] = useState(false)
  const [fading, setFading] = useState(false)
  // Tap is armed a beat AFTER reveal so an eager tap can't skip the
  // celebration the instant it appears. Only meaningful when awaitTap.
  const [tapArmed, setTapArmed] = useState(false)
  /* ⛔ `awaitTap` is read through a ref, and is NOT in the effect's dependency
   *  array. It decides how a flash BEHAVES while it is on screen; it must not
   *  be able to start a new one.
   *
   *  The host lowers it and opens the continuation menu in the same commit
   *  (`handleFlashContinue` → `setAwaitFlashTap(false)`, then the held closure's
   *  `setShowPieceComplete(true)`), and on the last exercise it never calls
   *  `resetBoard()`, so `phase` stays `"success"`. As a dependency, that prop
   *  change re-ran the setup, took the auto-dismiss branch, and REPLAYED the
   *  whole celebration — confetti and lottie — underneath the menu that had
   *  just mounted (playtest 2026-08-08). A moment does not come back.
   *
   *  Safe because the value is always correct on the run that matters: the host
   *  arms `awaitTap` in the SAME commit that sets the phase, so the first run
   *  for a given flash already sees it. And the only other way it drops is
   *  `resetBoard()`, which also sets `phase = "ready"` — that DOES re-run the
   *  effect, through `flash`, and hides the overlay via the `!flash` branch. */
  const awaitTapRef = useRef(awaitTap)
  awaitTapRef.current = awaitTap
  const flash = PHASE_FLASH[phase]
  const isSuccess = phase === 'success'
  const flashText = flash ? tFlash(flash.textKey) : ''
  const hasRescue = phase === 'failure' && Boolean(failureRescueSlot)

  /* The entry beat: the phase flips the instant the move resolves, but the
     board is still animating the piece onto the star. Holding the banner back
     ~600ms lets the player SEE the capture land before the celebration covers
     it (founder 2026-07-17). Timers are offset by this beat so the total
     on-screen time is unchanged. */
  const entryBeat = isSuccess ? 600 : 450

  useEffect(() => {
    if (!flash) {
      setVisible(false)
      setFading(false)
      setTapArmed(false)
      return
    }

    setVisible(false)
    setFading(false)
    setTapArmed(false)

    const revealTimer = setTimeout(() => setVisible(true), entryBeat)

    if (hasRescue) {
      /* Failure-with-rescue: single coherent moment — the rescue
         modal fades in (after the beat) alongside the scrim instead of
         the legacy banner-then-modal 2-step (user feedback
         2026-05-31: the prior split felt disjointed). No autodismiss
         either: the flash holds until the parent transitions phase
         away from 'failure'. */
      return () => clearTimeout(revealTimer)
    }

    if (awaitTapRef.current) {
      /* Tap-to-continue: no auto-dismiss at all — the overlay holds until the
         player taps (the host defers the advance to that same tap). Arm the tap
         a beat after reveal so the celebration is seen and an eager tap can't
         skip it the instant it appears. */
      const armTimer = setTimeout(() => setTapArmed(true), entryBeat + 550)
      return () => {
        clearTimeout(revealTimer)
        clearTimeout(armTimer)
      }
    }

    /* Success holds longer so the radial burst + gentle gravity fall
       (~3s + delays) can play through. Failure-without-rescue (rare
       — host that doesn't wire failureRescueSlot) keeps the legacy
       short flash. 1.8/2.2s is enough to read "Try Again" + the
       avatar without dragging on a 3-fail run. All offset by the beat. */
    const fadeAt = entryBeat + (isSuccess ? 2700 : 1800)
    const hideAt = entryBeat + (isSuccess ? 3100 : 2200)

    const fadeTimer = setTimeout(() => setFading(true), fadeAt)
    const hideTimer = setTimeout(() => setVisible(false), hideAt)

    return () => {
      clearTimeout(revealTimer)
      clearTimeout(fadeTimer)
      clearTimeout(hideTimer)
    }
  }, [phase, flash, isSuccess, hasRescue, entryBeat])

  /* The consequence rides the SUCCESS flash only, and only once it is actually
     on screen — the flash holds back an entry beat, so firing on mount would
     count an announcement the player never saw. AC-10: with 443 players there
     is no power for an A/B, so frequency by kind is the only signal there is. */
  const announcedKind =
    isSuccess && visible ? (consequence?.kind ?? null) : null
  useEffect(() => {
    if (!announcedKind) return
    track('consequence_shown', { kind: announcedKind, surface: 'exercise' })
  }, [announcedKind])

  /* Star Sweep — "the CTA was seen".
   * ⛔ Must live ABOVE the `!visible || !flash` early return: a hook below it
   * runs on some renders and not others, which is a hooks-order crash, not a
   * subtle bug. Gated on `visible` instead, so it reports when the block is
   * genuinely on screen rather than when the component merely mounted.
   * Reported from an effect and not from render: a render-time call fires on
   * every re-render of the same success and would inflate the denominator of
   * the conversion rate this experiment exists to read. */
  const sweepRecordVisible = visible && isSuccess && sweepResult !== undefined
  /* ⛔ Gated on `showReplayCta`, NOT merely on the record being visible.
   * A perfect run shows the record and NO call to action, and firing
   * `sweep_replay_cta_shown` there counts an impression of a button that does
   * not exist — inflating the denominator of the exact conversion rate this
   * event exists to measure. Caught in production data, not in tests: real rows
   * carried `gap_to_perfect: 0`, which is by definition a run with no CTA. */
  const sweepCtaVisible = sweepRecordVisible && sweepResult?.showReplayCta === true
  useEffect(() => {
    if (sweepCtaVisible && sweepResult) onSweepCtaShown?.(sweepResult)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sweepCtaVisible, sweepResult?.bestMoves, sweepResult?.optimalMoves])

  function handleTapContinue() {
    if (!awaitTap || !tapArmed) return
    setFading(true)
    setTimeout(() => {
      setVisible(false)
      onContinue?.()
    }, 260)
  }

  if (!visible || !flash) return null

  /* Theme slot, not a raw /art path. Both slots default to the very files the
     hard-coded <picture> used to name, so the default theme is pixel-identical
     — and a PRO theme now reaches this overlay, which it could not while the
     avatar bypassed the resolver. */
  const avatarSlot = isSuccess
    ? ('exercises.avatar-fun' as const)
    : ('exercises.avatar-try-again' as const)

  const consequenceLine =
    isSuccess && consequence
      ? (() => {
          const message = consequenceMessage(consequence)
          return tConsequence(message.key, message.values)
        })()
      : null

  /* Wolf block extracted so both layouts (rescue + non-rescue) can
     render it without JSX duplication. The headline is LIVE Rowdies text
     (var(--font-game-action)) instead of the old baked-in welldone/try-again
     art, so it translates (ES: "¡Bien hecho!" / "Reintenta") and the lesson
     line can sit beneath it (founder 2026-07-17).

     Geometry now lives in CelebrationStack, shared with the Daily sheet —
     which had been carrying a stale copy of these exact measurements. What
     stays here is what is genuinely this surface's: which avatar the phase
     picks, whether there is a lesson to show, and the success-only fireworks. */
  const wolfBlock = (
    <CelebrationStack
      text={flashText}
      stroke={flash.stroke}
      accent={flash.accent}
      avatarSlot={avatarSlot}
      lesson={
        isSuccess && lessonTitle ? tFlash('lesson', { title: lessonTitle }) : null
      }
    >
      {isSuccess && <ConfettiBurst />}
      {isSuccess && (
        <div className="pointer-events-none absolute inset-0">
          <LottieAnimation
            src="/animations/sparkle-burst.lottie"
            loop={false}
            className="h-full w-full"
          />
        </div>
      )}
    </CelebrationStack>
  )

  /* Reward pills — surface "what the player just gained" so the
     shield rescue mechanic gains psychological weight when the next
     failure threatens it (commit 2 of polish pass). Success-only;
     never renders during failure. */
  const showStarPill =
    isSuccess && typeof lastEarnedStars === 'number' && lastEarnedStars > 0
  const showStreakPill =
    isSuccess && typeof streakCount === 'number' && streakCount >= 2
  const rewardPills =
    showStarPill || showStreakPill ? (
      <div className="overlay-reward-row" aria-hidden="true">
        {showStarPill ? (
          <span className="overlay-reward">
            <ThemeAssetPicture slot="shared.star" alt="" aria-hidden="true" />
            <span className="overlay-reward-label">+{lastEarnedStars} Stars</span>
          </span>
        ) : null}
        {/* COMBO = Session Combo (consecutive correct exercises, from
            useStreak/`chesscito:streak`) — NOT the daily streak. See
            docs/product/2026-07-23-combo-streak-vocabulary.md. Reuses the
            `exercises.combo` slot the drawer already renders, so the reward
            and the counter that tracks it share one icon. */}
        {showStreakPill ? (
          <span className="overlay-reward">
            <ThemeAssetPicture slot="exercises.combo" alt="" aria-hidden="true" />
            <span className="overlay-reward-label">×{streakCount} Combo</span>
          </span>
        ) : null}
      </div>
    ) : null

  /* Star Sweep record — the experiment's whole surface.
     The player is told what the RECORD is and how far it sits from the
     theoretical minimum, so the invitation is "beat 9", not "you played 10".
     A perfect record renders as an achievement with NO call to action:
     inviting someone to beat the unbeatable is the kind of number a player
     reads as a lie.
     ⚠️ Copy is hardcoded English like its neighbours (`+N Stars`, `×N Combo`)
     rather than routed through `editorial.ts` — matching the surrounding
     overlay. If this graduates past the experiment it should move into the
     bundle, and the ES bundle guard covers the whole bundle. */
  /* ONE muted pill, read as a phrase rather than a two-axis table, and NOT gold:
     in this overlay gold already means "you gained this" (the reward pills), and
     the record is state that outlives the run. Same radius and type family as
     `.overlay-reward-label` so it joins the existing grammar instead of adding a
     third one. The replay CTA is NOT here — it is a choice, and it renders as
     text beside "Tap to Continue" (see below). */
  const sweepRecord = sweepRecordVisible && sweepResult ? (
    <span className="sweep-record" data-testid="sweep-record">
      {tFlash('sweepBest')}{' '}
      <b data-testid="sweep-best">{sweepResult.bestMoves}</b>
      {' · '}
      {/* The right-hand term is the goal while there is one, and the achievement
          once there is not. "PERFECT RUN · PERFECT 3" would say it twice; the
          best number stays either way, because it is what the player owns. */}
      {sweepResult.isPerfect ? (
        <b data-testid="sweep-perfect-run" className="is-perfect">
          {tFlash('sweepPerfectRun')}
        </b>
      ) : (
        <>
          {tFlash('sweepPerfect')}{' '}
          <b data-testid="sweep-perfect">{sweepResult.optimalMoves}</b>
        </>
      )}
    </span>
  ) : null

  /* The choice, as TEXT and as a sibling of the tap prompt. It was a gold button,
     which made two gold objects compete at different priorities and told the
     player which exit was "right" — while gold, in this overlay, had already come
     to mean "reward". Two doors out of the same moment: keep going, or go back. */
  const sweepReplayCta =
    sweepRecordVisible && sweepResult?.showReplayCta ? (
      <button
        type="button"
        className="sweep-record-cta"
        data-testid="sweep-replay-cta"
        data-gap={sweepResult.gapToPerfect}
        /* ⛔ stopPropagation is load-bearing, not hygiene. The scrim carries
           `onClick={handleTapContinue}` whenever `awaitTap` is armed — which is
           every success path. Without it the tap does BOTH: replays the board AND
           advances, so the player asks to beat their record and is moved
           somewhere else. */
        onClick={(e) => {
          e.stopPropagation()
          onSweepReplay?.()
        }}
      >
        {tFlash('sweepTryAgain', { gap: sweepResult.gapToPerfect })}
      </button>
    ) : null


  /* Rescue path: the FailRescueModal is a fully self-contained
     overlay (its own scrim + panel + wolf inside the panel asset).
     PhaseFlash hands rendering entirely over to it — no wrapping
     scrim, no separate wolf block — so the user sees a single
     coherent moment fading in. The modal's `visible` prop is
     controlled by the slot itself; PhaseFlash just decides whether
     to mount the React subtree.

     Non-rescue path (success, or failure without a wired host):
     legacy scrim + wolf + reward pills, unchanged. */
  if (hasRescue) {
    return <>{failureRescueSlot}</>
  }

  return (
    <div
      className={`fixed inset-0 z-[70] flex items-center justify-center candy-modal-scrim transition-opacity duration-400 ${
        awaitTap ? 'pointer-events-auto cursor-pointer' : 'pointer-events-none'
      } ${fading ? 'opacity-0' : 'opacity-100'}`}
      onClick={awaitTap ? handleTapContinue : undefined}
      onKeyDown={
        awaitTap
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') handleTapContinue()
            }
          : undefined
      }
      role={awaitTap ? 'button' : undefined}
      tabIndex={awaitTap ? 0 : undefined}
      aria-label={awaitTap ? tFlash('tapToContinue') : undefined}
    >
      <div className="flex flex-col items-center gap-3 px-4">
        {wolfBlock}
        {rewardPills}
        {/* The record sits between the celebration and the consequence: the
            pills say what was won, this says what is left to beat, and the
            consequence says what it moved. */}
        {sweepRecord}
        {/* THE CONSEQUENCE (Paso 1) — last, and below the reward pills on
            purpose: the pills are the celebration ("+2 Stars"), this is the
            information ("7 of 8 toward your badge"). Reading order follows
            that: what you won, then what it moved. */}
        {consequenceLine ? (
          <p
            data-testid="consequence-line"
            className="playhub-phase-flash-consequence"
          >
            {consequenceLine}
          </p>
        ) : null}
      </div>
      {/* Tap-to-continue prompt — glowing Rowdies text near the bottom, armed a
          beat after the flash appears (founder reference 2026-07-17).
          The replay CTA rides ABOVE it as its sibling: two ways out of the same
          moment, presented at the same weight so the player picks rather than
          being told which one is right. */}
      {sweepReplayCta ? (
        <div className="sweep-record-cta-row">{sweepReplayCta}</div>
      ) : null}
      {awaitTap && tapArmed ? (
        <div className="playhub-phase-flash-tap" aria-hidden="true">
          {tFlash('tapToContinue')}
        </div>
      ) : null}
    </div>
  )
}

export function MissionPanelCandy({
  selectedPiece,
  onOpenPieceSheet,
  pieceProgress,
  phase,
  targetLabel,
  score,
  board,
  exerciseDrawer,
  balanceChip,
  contextualAction,
  persistentDock,
  isCapture = false,
  trainingPath,
  canOfferScoreSave,
  isSavingScore,
  scoreSaved,
  saveFailed,
  onRetrySave,
  totalStars,
  maxPossibleStars,
  canSaveOnChain,
  onSaveOnChain,
  isSavingOnChain,
  isDockSheetOpen,
  labyrinthMode = false,
  diagonalRunMode = false,
  coverageMode = false,
  labyrinthOptimalMoves,
  labyrinthId,
  labyrinthTitle,
  onLabyrinthSelect,
  headerSlot,
  actionRowLeft,
  actionRowRight,
  actionRowCenter,
  floatingActionSlot,
  shieldCount,
  streakCount,
  lastEarnedStars,
  sweepCounter,
  sweepResult,
  onSweepReplay,
  onSweepCtaShown,
  pieceHint,
  exercisePrompt,
  exerciseTitle,
  failureRescueSlot,
  missionStatus,
  awaitTapToContinue,
  onFlashContinue,
  consequence,
}: MissionPanelProps) {
  const tMission = useTranslations('MISSION_BRIEFING_COPY')
  const tHud = useTranslations('HUD_COPY')
  // Mission-detail open state — owned here so we can auto-close it
  // when the parent signals a dock destination sheet is opening.
  const [missionDetailOpen, setMissionDetailOpen] = useState(false)

  useEffect(() => {
    if (isDockSheetOpen) {
      setMissionDetailOpen(false)
    }
  }, [isDockSheetOpen])

  /* Candy-palette chip class — replaces the legacy var(--surface-c-mid)
     dark navy background that was leftover from the pre-candy era.
     Warm cream paper bg + warm-brown text + soft amber border so the
     header reads as part of the same family as the candy modals,
     dock sheets, and the toggle pill below. */
  const candyChipTextStyle = {
    color: 'rgba(63, 34, 8, 0.95)',
    textShadow: '0 1px 0 rgba(255, 245, 215, 0.65)',
  } as const

  // Pivot Challenge is not measured in moves: suppress the optimal-moves chip so
  // it never reads "2" (or "0 / 2 moves") — it falls back to the target square.
  const showMoveCounter = labyrinthMode && !!labyrinthOptimalMoves && !diagonalRunMode
  const visibleMissionLabel =
    showMoveCounter
      ? (labyrinthTitle ?? String(labyrinthOptimalMoves))
      : isCapture
      ? tMission('captureLabel')
      : coverageMode
      ? // A coverage game has NOWHERE to move to, so the "Move to" frame is
        //  meaningless on it: the tour shipped reading "Move to Cover 80%" and
        //  queens read "Move to queen 1/5" (founder, 2026-07-16). The label is
        //  already the whole statement — show it as it is.
        targetLabel
      : tMission('visibleMissionTargetFormat', { target: targetLabel })

  /* The band's tail — what the band SAYS beyond where to go. It read "Move to
     b6" and nothing else for an exercise, and a bare "4" for a labyrinth, while
     the lesson sat unread inside the mission modal (founder, 2026-07-16).
     Precedence: a live game line (Diagonal Run) always wins; a Special Training
     level names its cost; an exercise names its lesson. `title` is the right
     field for this and `playerPrompt` is not — the title is curated short and
     imperative ("Step by step"), while the prompt is a full sentence that a
     30px strip can only truncate into noise. The prompt stays in the modal,
     which is where it fits. */
  const missionTail =
    missionStatus?.message ??
    (showMoveCounter
      ? tMission('missionMovesFormat', { moves: labyrinthOptimalMoves })
      : exerciseTitle)
  const missionAriaLabel =
    showMoveCounter
      ? tMission('openDetailsLabyrinthAriaFormat', { moves: labyrinthOptimalMoves })
      : isCapture
        ? tMission('openDetailsCaptureAriaLabel')
        : tMission('openDetailsTargetAriaFormat', { target: targetLabel })

  /* Mission peek — full-width band below the two chips (2026-07-15),
     compacted to a SLIM strip on Sally's unified-tray pass (same day):
     the chip row and this band read as ONE quest tray, so the band
     carries a single text line (~30px) instead of panel weight (~50px)
     and gives the recovered height back to the board. Full-width keeps
     the tap target generous despite the reduced height (Fitts: 390px
     wide beats a 44px pill). Same MissionDetailSheet trigger and tap
     behavior; Diagonal Run band palette. The E2E hooks
     (`mission-optimal-moves` testid + data-* attrs, `Open mission
     details` aria-label) are kept verbatim on the same elements. */
  const missionBand = (
    <button
      type="button"
      data-testid={missionStatus ? 'dr-band' : 'mission-band'}
      data-phase={missionStatus?.phase}
      className={`relative w-full candy-tray-pill min-h-[36px]${CHESSCITO_LITE_MODE ? " learn-stage-mission" : ""}`}
      aria-label={missionAriaLabel}
    >
      {/* Pending on-chain save → pulsing dot, same art as DAILY / reward
          rail. Invites the player into Missions where "Save proof" lives.
          Save-On-Chain's PRIMARY entry is the Leaders footer; this stays a
          secondary hint. */}
      {canSaveOnChain ? <PinStatusMarker status="pending" /> : null}
      <CandyIcon name="crosshair" className="candy-tray-pill-icon" />
      <span
        key={targetLabel}
        className={`text-xs font-extrabold leading-tight ${CHESSCITO_LITE_MODE ? "min-w-0 whitespace-normal" : "shrink-0 truncate"}`}
        style={candyChipTextStyle}
        data-testid={showMoveCounter ? 'mission-optimal-moves' : undefined}
        data-optimal-moves={showMoveCounter ? labyrinthOptimalMoves : undefined}
        data-labyrinth-id={labyrinthMode ? labyrinthId : undefined}
        data-labyrinth-title={labyrinthMode ? labyrinthTitle : undefined}
      >
        {visibleMissionLabel}
      </span>
      {/* Star Sweep live counter. Rendered only when the host passes one, which
          it does only for boards with more than one goal — see `sweepCounter`.
          ⚠️ Anchored by a DOM assertion, never by the VR: `hub-clean` tolerates
          ~1.646 px and a chip this size is ~450, so a photo cannot tell whether
          it rendered at all. */}
      {sweepCounter ? (
        /* ⛔ THE STAR IS NOT DECORATION. A bare "0 / 3" next to a level title
           reads as "level 0 of 3" — the 2026-08-19 smoke reported exactly that
           ("it makes it feel like three labyrinths or three rounds"). The icon
           ties the number to the stars DRAWN ON THE SQUARES of the board in
           front of the player, which is what it has always counted. The
           `aria-label` says the same thing in words for anyone who cannot see
           the icon, and it is the only place "on this board" is stated.
           ⚠️ `aria-hidden` on the digits, or the label would be read twice. */
        <span
          className="inline-flex shrink-0 items-center gap-0.5 text-xs font-extrabold leading-tight tabular-nums"
          style={candyChipTextStyle}
          data-testid="sweep-counter"
          data-collected={sweepCounter.collected}
          data-total={sweepCounter.total}
          aria-label={tMission('sweepCounterAriaFormat', {
            collected: sweepCounter.collected,
            total: sweepCounter.total,
          })}
        >
          {/* No `aria-hidden` here: CandyIcon already defaults to hidden when
              given no `label`, and passing it explicitly would collide with
              the one the component sets itself. */}
          <CandyIcon name="star" className="h-3 w-3" />
          <span aria-hidden="true">
            {sweepCounter.collected} / {sweepCounter.total}
          </span>
        </span>
      ) : null}
      {/* The tail: the live Diagonal Run line, a level's move cost, or the
          exercise's lesson. One band, two facts — where to go, and what this
          is about. Carries the `dr-band-msg` hook (only when a game owns the
          line) so the real-flow E2E keeps reading it from wherever it renders. */}
      {missionTail ? (
        <span
          className={`text-xs font-semibold leading-tight opacity-90 ${CHESSCITO_LITE_MODE ? "min-w-0 whitespace-normal" : "truncate"}`}
          style={candyChipTextStyle}
          data-testid={missionStatus ? 'dr-band-msg' : 'mission-band-tail'}
        >
          <span aria-hidden="true" className="mx-1 opacity-50">
            ·
          </span>
          {missionTail}
        </span>
      ) : null}
    </button>
  )

  return (
    // GlobalStatusBar (Z1) lives above this section in <main>'s flex
    // column; this shell consumes the remaining height instead of
    // owning 100dvh, otherwise Z1 + 100dvh would push the dock past
    // the viewport. See spec docs/specs/ui/global-status-bar-spec-2026-05-02.md
    // §10 canary plan.
    <section className={`mission-shell mission-shell-candy atmosphere flex min-h-0 flex-1 flex-col overflow-hidden${CHESSCITO_LITE_MODE ? " learn-stage" : ""}`}>
      {/* Paper/wood quest tray. Sally read: a single diegetic control
          tray, not four unrelated floating chips. Built with CSS and
          existing chess sprites.
          IMPORTANT: NO unifying border with Z1. Per Sally's pass 6
          guidance: Z1 (identity chrome) and this quest tray (game
          context — piece selector, mission peek, exercise drawer, layer
          toggle, shield count) are PHILOSOPHICALLY DIFFERENT zones.
          Binding them with a shared divider grouped them visually into
          a single "header" band that violated the user's mental model
          (back+PRO belong in chrome; chips belong in game context).
          Keep them visually separated — Z1 floats above, quest tray
          floats below with negative space between. */}
      <div className="mt-0.5 px-3 py-1.5">
        <div className="flex items-center gap-1">
          <div className="flex-1 min-w-0">
            {/* No caret here: in this HUD the chip opens the piece's PATH, not
                a picker. Choosing a piece lives in the Badges sheet, which the
                dock already opens — the chip pointing there too was the same
                door twice. A caret would keep promising a choice this tap does
                not make. */}
            <PiecePickerTrigger
              selectedPiece={selectedPiece as keyof typeof PIECE_LABELS}
              onClick={onOpenPieceSheet}
              showLabel
              showCaret={false}
              progress={pieceProgress}
            />
          </div>
          <div className="shrink-0 min-w-[4.5rem]">
            {exerciseDrawer}
          </div>
          {/* Peones balance — third slot, so the tray reads
           *  [piece] [stars|shields|combo] [peones] (2026-07-21).
           *
           *  Deliberately joins the EXISTING row instead of adding one:
           *  a second row would cost vertical space the board owns, and
           *  at 390px the board is already the scarce resource. The
           *  compression lands on the piece picker (flex-1, its label is
           *  the reducible part), never on the board.
           *
           *  Z2 by design: the header (Z1) stays Account-only per UX
           *  spec §6. A balance you earn and spend by playing is game
           *  context, not identity chrome — same zone as stars and
           *  shields, which is exactly where a player looks for it. */}
          {balanceChip ? (
            <div className="shrink-0">{balanceChip}</div>
          ) : null}
        </div>

        {/* Mission band — full-width, attached right under the chip row
            (2026-07-15, Sally unified-tray pass). mt-1 keeps it visually
            glued to the chips so row + band read as one tray, not two
            stacked headers. Tap opens the same MissionDetailSheet. */}
        <div className="mt-1">
          <MissionDetailSheet
            open={missionDetailOpen}
            onOpenChange={setMissionDetailOpen}
            selectedPiece={selectedPiece as keyof typeof PIECE_LABELS}
            targetLabel={targetLabel}
            isCapture={isCapture}
            exercisePrompt={exercisePrompt}
            score={score}
            trainingPath={trainingPath}
            onLabyrinthSelect={onLabyrinthSelect}
            canOfferScoreSave={canOfferScoreSave}
            isSavingScore={isSavingScore}
            scoreSaved={scoreSaved}
            saveFailed={saveFailed}
            onRetrySave={onRetrySave}
            totalStars={totalStars}
            maxPossibleStars={maxPossibleStars}
            canSaveOnChain={canSaveOnChain}
            onSaveOnChain={onSaveOnChain}
            isSavingOnChain={isSavingOnChain}
            trigger={missionBand}
          />
        </div>

        {/* QA F2 (2026-06-11): the full-width BACK TO EXERCISES band is
            gone — it resurrected the retired tab strip visually. The
            exit affordance now lives as a muted ActionPin in the host's
            contextual action row. */}

        {/* Shield chip standalone row removed 2026-05-31: shield count
            now lives INSIDE the candy-tray-pill stars trigger (see
            ExerciseDrawer trigger). One row, not two — consistent
            with the rest of the candy-tray-pill HUD family. */}
      </div>

      {/* Optional header slot (e.g., Daily Tactic card). Rendered between
          the chip row and the board so it's the first thing the player
          sees on hub entry without competing with the mission CTA. */}
      {headerSlot && <div className="shrink-0 mx-2 mt-2">{headerSlot}</div>}

      {/* Zone B: Board Stage — flex-1, maximum space. No panel frame so the
          board image floats directly on the grass field bg. */}
      <div className="board-stage-focus relative min-h-0 flex-1 mx-2 mt-1">
        {board}
        {/* Sprint 4 commit L — floating overlay anchored to the
            bottom-right of the board zone (grass strip between the
            board and the action row). Founder UX call 2026-06-08:
            top-right was occluding pieces that start in h7/h8/g8.
            Bottom-right keeps the chip near the board for context
            but moves it out of the playable area entirely. */}
        {floatingActionSlot && (
          <div className="pointer-events-none absolute bottom-2 right-2 z-30 flex max-w-[55%] justify-end">
            {floatingActionSlot}
          </div>
        )}
      </div>

      {/* Zone C: action row — 3-column grid (Sally composition pass
          2026-06-11). Edges host the PERSISTENT entry points (Daily
          left, Special Training right) so they keep their muscle-memory
          anchors; the middle column groups the IN-CONTEXT actions
          (Hint + SAVE/CLAIM) centered with even gaps — 1 pin sits at
          the exact geometric center, 2-3 group around it, never a
          one-sided hole. `1fr auto 1fr` keeps the center group at the
          true screen center even when only one edge slot is mounted.
          All columns align by vertical center (pedestals have no label,
          pins do — bottom-alignment is what knocked Daily askew). */}
      <div
        className="mx-2 grid min-h-[4.75rem] shrink-0 grid-cols-[1fr_auto_1fr] items-center"
        style={{ marginTop: 'var(--shell-gap-xs)' }}
      >
        <div className="flex items-center justify-start">{actionRowLeft}</div>
        <div className="flex items-center justify-center gap-3">
          {actionRowCenter}
          {contextualAction}
        </div>
        <div className="flex items-center justify-end">{actionRowRight}</div>
      </div>

      {/* Dock — persistent navigation.
          - z-[60] on the direct child of .atmosphere escapes the
            z-index: 1 stacking context that .atmosphere > * forces.
          - pointer-events-auto re-enables clicks while a Radix Sheet
            is open. Radix in modal=true sets pointer-events: none on
            the portal's siblings (our entire page tree) so outside
            clicks can't hit underlying elements. That also disables
            the dock visually-on-top. pointer-events: auto on the
            wrapper restores interactivity for dock + descendants
            without touching Radix's modal semantics elsewhere. */}
      {persistentDock ? <div
        className="shrink-0 relative z-[60] pointer-events-auto"
        style={{
          paddingBottom: IS_LOCAL_LEARN ? 0 : 'max(env(safe-area-inset-bottom, 0px), var(--chesscito-android-safe-bottom, 0px))',
          marginTop: 'var(--shell-gap-sm)',
        }}
      >
        {persistentDock}
      </div> : null}

      {/* Fullscreen phase flash — auto-fades */}
      <PhaseFlash
        phase={phase}
        failureRescueSlot={failureRescueSlot}
        streakCount={streakCount}
        lastEarnedStars={lastEarnedStars}
        sweepResult={sweepResult}
        onSweepReplay={onSweepReplay}
        onSweepCtaShown={onSweepCtaShown}
        lessonTitle={exerciseTitle}
        awaitTap={awaitTapToContinue}
        onContinue={onFlashContinue}
        consequence={consequence}
      />
    </section>
  )
}
