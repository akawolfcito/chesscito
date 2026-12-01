"use client";

import { useCallback, useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { HintCue } from "./hint-motion";
import { HintRing, useProgressiveHint } from "@/components/exercises/use-progressive-hint";
import { RewardedHintDialog } from "@/components/exercises/android-hint-button";
import { useHintAuthorization } from "@/lib/hints/authorization-context";
import { ThemeAssetPicture } from "@/components/themes/theme-asset-picture";
import { posToString } from "@/lib/game/notation";
import type { BoardPosition, PieceId } from "@/lib/game/types";

type Props = {
  piece: PieceId;
  principle?: string;
  position?: BoardPosition;
  recommendation: BoardPosition | null;
  conceptualOnly?: boolean;
  onReveal: (cue: HintCue | null) => void;
};

const NOTICE_MS = 3000;

function concept(piece: PieceId, principle?: string) {
  if (piece !== "pawn") return piece;
  if (principle?.startsWith("promotion")) return "pawnPromotion";
  if (principle?.includes("capture")) return "pawnCapture";
  return piece;
}

export function ProgressiveHint({
  piece,
  principle,
  position,
  recommendation,
  conceptualOnly = false,
  onReveal,
}: Props) {
  const label = useTranslations("PEONES_HINT_COPY");
  const t = useTranslations("ANDROID_HINT_COPY.progressive");
  const copy = useTranslations("ANDROID_HINT_COPY");
  const authorization = useHintAuthorization();
  const statusId = useId();
  const stageId = useId();
  const boardCopy = useTranslations("BOARD_HINT_COPY");
  const origin = position ? posToString(position) : null;
  const destination = recommendation ? posToString(recommendation) : null;
  const hasVisualHint = !conceptualOnly && origin !== null && destination !== null && destination !== origin;
  const scope = JSON.stringify([piece, principle, origin, destination, conceptualOnly]);
  const [cue, setCue] = useState<HintCue["stage"] | null>(null);
  const deliverCue = useCallback((next: HintCue | null) => {
    setCue(next?.stage ?? null);
    onReveal(next);
  }, [onReveal]);
  const pack = useProgressiveHint(
    hasVisualHint && position && recommendation
      ? { scope, origin: position, destination: recommendation }
      : null,
    piece,
    deliverCue,
  );
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const request = useRef<symbol | null>(null);
  const { stage, illuminated, advance } = pack;

  useLayoutEffect(() => {
    setOpen(false);
    setPending(false);
    setUnavailable(false);
    setCue(null);
    return () => {
      request.current = null;
    };
  }, [scope, onReveal]);

  useLayoutEffect(() => {
    if (!unavailable) return;
    const timer = setTimeout(() => setUnavailable(false), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [unavailable]);

  async function requestReward() {
    if (!authorization || !hasVisualHint || stage !== null || request.current) return;
    const token = Symbol();
    request.current = token;
    setOpen(false);
    setPending(true);
    setUnavailable(false);
    const outcome = await authorization.authorize(() => request.current === token).catch(() => "unavailable");
    if (request.current !== token) return;
    request.current = null;
    setPending(false);
    if (outcome === "earned") {
      advance();
    } else if (outcome === "unavailable") {
      setUnavailable(true);
    }
  }

  const guidance = cue === "path"
    ? `${boardCopy("selectPieceFirst")} (${origin}). ${t(concept(piece, principle))}`
    : cue === "target" && destination ? copy("destination", { square: destination })
    : cue === "move" && destination ? t("move", { square: destination }) : null;

  const pin = (
      <button
        type="button"
        aria-label={label("pinLabel")}
        aria-controls={statusId}
        aria-describedby={stage !== null ? stageId : undefined}
        aria-busy={pending}
        disabled={!authorization || !hasVisualHint || pending}
        className="action-pin action-pin--pin flex flex-col items-center gap-1"
        onClick={stage !== null ? advance : undefined}
      >
        <span className="action-pin-submit-pedestal relative flex shrink-0 items-center justify-center">
          <ThemeAssetPicture slot="peones.hint" alt="" aria-hidden="true" className="object-contain" draggable={false} />
          {stage !== null && <HintRing illuminated={illuminated} />}
        </span>
        <span className="action-pin-label game-label text-nano font-bold uppercase tracking-[0.12em] text-[rgba(63,34,8,0.85)]">
          {label("pinLabel")}
        </span>
      </button>
  );

  return (
    <div className="relative">
      {stage !== null || !hasVisualHint || !authorization ? pin : (
        <RewardedHintDialog open={open} onOpenChange={setOpen} trigger={pin} onConfirm={() => void requestReward()} progressive />
      )}
      {stage !== null && (
        <span id={stageId} className="sr-only">{copy(`stage.${stage}`)}</span>
      )}
      <div id={statusId} role="status" className="sr-only">
        {guidance}
      </div>
      {unavailable && (
        <div className="pointer-events-none absolute bottom-full left-1/2 z-10 w-[min(74vw,17rem)] -translate-x-1/2">
          <div className="flex items-center gap-1 rounded-lg border border-[#a2b66f] bg-[#fff1ce] py-1 pl-3 pr-1 text-xs font-semibold leading-tight text-[#432a18] shadow">
            <p role="status">{copy("unavailable")}</p>
            <button type="button" aria-label={copy("dismissNotice")} onClick={() => setUnavailable(false)}
              className="pointer-events-auto grid size-11 shrink-0 place-items-center">
              <span aria-hidden="true">×</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
