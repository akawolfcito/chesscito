"use client";

/**
 * PeonesHintButton — paid Hint affordance for piece exercises.
 *
 * Sprint 4 commit E originally landed with a textual reveal banner.
 * Sprint 4 commit I (founder visual-first directive 2026-06-08)
 * REPLACES the banner with a board-cell glow: the consumer passes
 * `firstStep` (optimal first move computed via BFS) and an
 * `onReveal(square | null)` callback. This component owns the spend
 * orchestration + auto-fade timer; rendering of the hint lives on
 * the board itself, not in the button's footprint. Resolves the
 * layout regression where the banner overflowed the action row.
 *
 * Visibility states:
 *  - guest        : muted chip "Connect to use Peones hints".
 *  - disabled     : returns null (labyrinth / non-playing phase).
 *  - unavailable  : no computable `firstStep` → dead pin, NO spend.
 *                   There is nothing to reveal, so there is nothing to
 *                   charge for (2026-07-21).
 *  - idle         : pill "Hint · 2 Peones".
 *  - loading      : same pill, aria-busy + disabled.
 *  - revealed     : same pill at slightly muted opacity for ~4s
 *                   while the board glow is up. Hint is on the
 *                   board, NOT in this component.
 *  - insufficient : pill + small "Not enough Peones" sublabel.
 *  - error        : pill + small "Hint unavailable right now"
 *                   sublabel.
 *
 * NEVER throws. NEVER touches localStorage. NEVER mutates global
 * balance cache. NEVER calls /api/peones/earn.
 */

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useAccount, useSignMessage } from "wagmi";

import { HintRing, useProgressiveHint, type ProgressiveHintPosition } from "@/components/exercises/use-progressive-hint";
import type { HintCue } from "@/components/exercises/hint-motion";
import { posToString } from "@/lib/game/notation";
import { submitPeonesSpend } from "@/lib/peones/spend-client";
import { SPEND_COST_BY_TARGET } from "@/lib/peones/spend-service";
import {
  emitPeonesSpendBlocked,
  emitPeonesSpendBypassed,
  emitPeonesSpendFailed,
  emitPeonesSpent,
} from "@/lib/peones/telemetry";
import type { BoardPosition, PieceId } from "@/lib/game/types";
import { ThemeAssetPicture } from "@/components/themes/theme-asset-picture";
import { CoachCostRibbon } from "@/components/coach/coach-cost-ribbon";

/** Peones price of one hint. Read from the canonical table so the chip
 *  copy (PEONES_HINT_COPY, which spells the number out) and the debit
 *  move together. */
const HINT_PEONES_COST = SPEND_COST_BY_TARGET.hint;

/** How long the board glow stays after a successful reveal before the
 *  parent is told to clear it. Matches the candy-style consumable
 *  toast feel — long enough to read, short enough to not block UX. */
const REVEAL_TTL_MS = 4000;

/** How long the insufficient / error sublabel stays before the button
 *  returns to its idle state. Shorter than REVEAL_TTL_MS because the
 *  sublabel is text-only feedback, not a paid reveal. */
const FEEDBACK_TTL_MS = 2500;

/** Founder D3 follow-up (2026-06-11) — the HINT chip carries its own
 *  sprite so it reads as an action icon, consistent with the SAVE /
 *  CLAIM reward pins. Kept across every connected state (idle,
 *  loading, revealed, feedback) so the morphing chip never jumps
 *  between icon+text and text-only layouts. Guest chip stays
 *  text-only: it advertises connecting, not spending. */
/** Format-negotiated hint sprite — the raw PNG is 52KB while the avif
 *  sibling is 8KB, and /exercises is the slowest route of the app. */
function HintIcon() {
  return (
    <ThemeAssetPicture slot="peones.hint" alt="" aria-hidden="true" className="object-contain" draggable={false} />
  );
}

type HintState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "revealed" }
  | { kind: "insufficient" }
  /** Transient 429 — separate from `error` so the chip can say
   *  "try again in a moment" instead of reading as broken (founder
   *  hint-race report 2026-06-10: the spend worked after a delay,
   *  but the generic copy made it look unavailable). */
  | { kind: "rate_limited" }
  | { kind: "error" };

type Props = {
  piece: PieceId;
  exerciseId: string;
  /** Per-attempt counter. Sprint 4 commit E hard-codes to 1 from the
   *  parent; retry-attempt tracking lights up in a later commit so a
   *  fresh hint can be paid for in a new attempt. */
  attemptSeq?: number;
  /** Parent's signal that the button should not render — labyrinth
   *  mode, non-playing phase, or any other "no hint right now" state. */
  disabled?: boolean;
  /** Sprint 4 commit I — square to glow when the hint is paid.
   *  Computed by the parent via `computeExerciseBfs(piece, exercise)`
   *  so this component stays free of game-logic knowledge. */
  firstStep?: BoardPosition | null;
  /** Called when the hint reveal state changes:
   *   - with `firstStep` → glow the cell
   *   - with `null`      → clear the glow (TTL elapsed) */
  onReveal?: (square: BoardPosition | null) => void;
  /** Explicit recovery action after an insufficient-balance response. */
  onTopUp?: () => void;
  progressivePosition?: ProgressiveHintPosition | null;
  onCue?: (cue: HintCue | null) => void;
  /** Test seam — production code passes nothing. */
  submitImpl?: typeof submitPeonesSpend;
};

export function PeonesHintButton({
  piece,
  exerciseId,
  attemptSeq = 1,
  disabled = false,
  firstStep = null,
  onReveal,
  onTopUp,
  submitImpl,
  progressivePosition,
  onCue,
}: Props) {
  const t = useTranslations("PEONES_HINT_COPY");
  const stageCopy = useTranslations("PROGRESSIVE_HINT_COPY");
  const { address, isConnected } = useAccount();
  /** Tapping HINT is an explicit request to spend, so it is allowed to ask for
   *  the signature the server needs. `ensureScoreSession` reuses memory and then
   *  disk first, so this prompts at most once every 2h (the session TTL). */
  const { signMessageAsync } = useSignMessage();
  const [state, setState] = useState<HintState>({ kind: "idle" });
  /** Track the active TTL timer so navigation + remount cleans up
   *  reliably — otherwise a stale setTimeout could fire `onReveal(null)`
   *  on a new exercise. */
  const progressive = progressivePosition !== undefined;
  const pack = useProgressiveHint(progressivePosition ?? null, piece, onCue);
  const confirmedAttempt = useRef<string | null>(null);
  const pendingAttempt = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (disabled) return null;

  // Guest path — muted pin, no fetch. Founder action-row pass
  // (2026-06-11): the pin keeps its sprite so the row stays uniform;
  // the connect nudge lives in the aria-label, not a long chip.
  if (!isConnected || !address) {
    return (
      <div
        className="action-pin action-pin--pin flex flex-col items-center gap-1 opacity-50"
        role="status"
        aria-label={t("guest")}
        data-testid="peones-hint-button"
        data-state="guest"
      >
        <span className="action-pin-submit-pedestal relative flex shrink-0 items-center justify-center">
          <HintIcon />
        </span>
        <span className="action-pin-label game-label text-nano font-bold uppercase tracking-[0.12em] text-[rgba(63,34,8,0.85)]">
          {t("pinLabel")}
        </span>
      </div>
    );
  }

  // Nothing to sell → nothing to charge (Peones V1 UX, 2026-07-21).
  //
  // The hint IS the board glow on `firstStep`. When the BFS cannot
  // produce one, the previous build still debited 2 Peones and still
  // reported "revealed", so the player paid and saw nothing. There is no
  // refund path in the ledger, and adding one to cover a bug we can
  // simply not commit would be backwards: the fix is to never reach the
  // endpoint. Rendered as a visibly dead pin so the affordance does not
  // silently vanish either.
  if (firstStep == null) {
    return (
      <div
        className="action-pin action-pin--pin flex flex-col items-center gap-1 opacity-50"
        role="status"
        aria-label={t("unavailable")}
        data-testid="peones-hint-button"
        data-state="unavailable"
      >
        <span className="action-pin-submit-pedestal relative flex shrink-0 items-center justify-center">
          <HintIcon />
        </span>
        <span className="action-pin-label game-label text-nano font-bold uppercase tracking-[0.12em] text-[rgba(63,34,8,0.85)]">
          {t("unavailable")}
        </span>
      </div>
    );
  }

  const wallet = address.toLowerCase();
  const idempotencyKey = `spend:hint:${wallet}:${piece}:${exerciseId}:${attemptSeq}`;
  const targetId = `${piece}:${exerciseId}:${attemptSeq}`;
  const submit = submitImpl ?? submitPeonesSpend;

  function scheduleClear() {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      onReveal?.(null);
      setState({ kind: "idle" });
      timerRef.current = null;
    }, REVEAL_TTL_MS);
  }

  function scheduleFeedbackClear() {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setState({ kind: "idle" });
      timerRef.current = null;
    }, FEEDBACK_TTL_MS);
  }

  async function handleClick() {
    if (pendingAttempt.current === idempotencyKey || state.kind === "revealed") return;
    if (progressive && (pack.stage !== null || confirmedAttempt.current === idempotencyKey)) {
      pack.advance();
      return;
    }
    pendingAttempt.current = idempotencyKey;
    const isCurrent = pack.captureScope();
    setState({ kind: "loading" });

    const result = await submit({
      wallet,
      amount: HINT_PEONES_COST,
      signMessage: ({ message }) => signMessageAsync({ message }),
      target: "hint",
      targetId,
      idempotencyKey,
      metadata: {
        piece,
        exerciseId,
        attemptSeq,
        surface: "exercises",
      },
    }).catch(() => ({ kind: "error", error: "network" } as const));
    pendingAttempt.current = null;

    // The exercise/attempt may have changed while the spend was in flight.
    // Its response must not reveal a square or open recovery on the next one.
    if (!mountedRef.current) return;

    if (result.kind === "success") {
      // Sprint 4 commit G — emit precedence:
      //   1. PRO bypass applied  → peones_spend_bypassed
      //   2. real debit (debited>0) → peones_spent
      //   3. duplicate fresh row (debited=0, no bypass) → no emit
      if (
        result.proBypassApplied &&
        result.quotaLimit != null &&
        result.quotaUsed != null
      ) {
        emitPeonesSpendBypassed({
          target: "hint",
          targetId,
          requested: HINT_PEONES_COST,
          debited: 0,
          newBalance: result.newBalance,
          attestationHash: result.attestationHash,
          quotaUsed: result.quotaUsed,
          quotaLimit: result.quotaLimit,
        });
      } else if (result.debited > 0 && !result.duplicate) {
        // Sprint 4 commit M.1 — emit gate tightened. Duplicate
        // idempotent retries return debited>0 in the response (the
        // ORIGINAL row's amount, not a new debit) but no fresh
        // Peones leave the wallet, so emitting `peones_spent` on
        // duplicate would double-count. Dashboard rule "spent ===
        // real Peones left the wallet" stays intact. Server-side
        // log.info("peones_spend_duplicate_hit") tracks duplicate
        // frequency for ops without polluting client telemetry.
        emitPeonesSpent({
          target: "hint",
          targetId,
          requested: HINT_PEONES_COST,
          debited: result.debited,
          newBalance: result.newBalance,
          attestationHash: result.attestationHash,
          duplicate: result.duplicate,
          proBypassApplied: result.proBypassApplied,
        });
      }
      // Glow the board cell + schedule the clear. `firstStep` is
      // guaranteed non-null here: the unavailable branch above returns
      // before any spend can be issued.
      if (progressive) {
        confirmedAttempt.current = idempotencyKey;
        setState({ kind: "idle" });
        if (isCurrent()) pack.advance();
        return;
      }
      onReveal?.(firstStep);
      setState({ kind: "revealed" });
      scheduleClear();
      return;
    }

    if (progressive && !isCurrent()) {
      setState({ kind: "idle" });
      return;
    }

    if (result.kind === "insufficient_balance") {
      emitPeonesSpendBlocked({
        target: "hint",
        targetId,
        requested: HINT_PEONES_COST,
        reason: "insufficient_balance",
      });
      setState({ kind: "insufficient" });
      if (!onTopUp) scheduleFeedbackClear();
      return;
    }

    emitPeonesSpendFailed({
      target: "hint",
      targetId,
      requested: HINT_PEONES_COST,
      reason: result.error,
    });
    setState(
      result.error === "rate_limited"
        ? { kind: "rate_limited" }
        : { kind: "error" },
    );
    scheduleFeedbackClear();
  }

  const stageDescription = pack.stage && progressivePosition
    ? stageCopy(pack.stage, {
        origin: posToString(progressivePosition.origin),
        square: posToString(progressivePosition.destination),
      })
    : null;
  const isLoading = state.kind === "loading";
  const hasAuthorization = progressive && confirmedAttempt.current === idempotencyKey;
  const isRevealed = state.kind === "revealed";
  const canTopUp = state.kind === "insufficient" && Boolean(onTopUp);
  const isFeedback =
    state.kind === "insufficient" ||
    state.kind === "rate_limited" ||
    state.kind === "error";

  // Founder action-row pass (2026-06-11) — the chip became a PIN so
  // HINT sits in the dock action row like SAVE/CLAIM: bare sprite +
  // nano label below. The label is the morphing surface (idle shows
  // the pin name; feedback states swap it), and a successful reveal
  // gets the green check marker from the check/dot system.
  const label =
    state.kind === "insufficient"
      ? t(canTopUp ? "getPeones" : "insufficient")
      : state.kind === "rate_limited"
        ? t("rateLimited")
        : state.kind === "error"
          ? t("error")
          : t("pinLabel");

  return (
    <div
      className="action-pin action-pin--pin pointer-events-auto flex flex-col items-center gap-1"
      data-testid="peones-hint-button"
      data-state={state.kind}
    >
      <button
        type="button"
        className="action-pin-submit-pedestal relative flex shrink-0 items-center justify-center disabled:opacity-70"
        aria-label={canTopUp ? t("getPeonesForHint") : hasAuthorization ? t("pinLabel") : t("button")}
        aria-description={stageDescription ?? (progressive ? t("progressivePurchase") : undefined)}
        aria-busy={isLoading}
        aria-disabled={isLoading || isRevealed || (isFeedback && !canTopUp)}
        disabled={isLoading || isRevealed || (isFeedback && !canTopUp)}
        onClick={() => {
          if (canTopUp) {
            setState({ kind: "idle" });
            onTopUp?.();
          } else {
            void handleClick();
          }
        }}
      >
        {isLoading ? (
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          />
        ) : (
          <HintIcon />
        )}
        {/* Price, visible BEFORE paying (2026-07-21). Until now the cost
         *  lived only in `button` — the aria-label — so a sighted player
         *  could not learn what a hint cost until one had already been
         *  bought. Same ribbon the Coach CTA uses, reading the same
         *  canonical table, so the two prices cannot drift apart or look
         *  like unrelated currencies. Hidden once the pin morphs into a
         *  transient state: mid-flight or post-reveal the number would
         *  read as a result rather than a price. */}
        {(state.kind === "idle" && !hasAuthorization) || canTopUp ? (
          <CoachCostRibbon target="hint" variant="tile" />
        ) : null}
        {pack.stage && <HintRing illuminated={pack.illuminated} />}
        {isRevealed ? (
          <span
            aria-hidden="true"
            className="action-pin-status action-pin-status--done"
          >
            ✓
          </span>
        ) : null}
      </button>
      {stageDescription && <span className="sr-only" role="status">{stageDescription}</span>}
      <span
        className="action-pin-label game-label text-nano font-bold uppercase tracking-[0.12em] text-[rgba(63,34,8,0.85)]"
        role={isFeedback ? "status" : undefined}
        aria-live={isFeedback ? "polite" : undefined}
      >
        {label}
      </span>
    </div>
  );
}
