"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { BoardPosition, PieceId } from "@/lib/game/types";
import { HINT_CUE_MS, type HintCue } from "./hint-motion";

const STAGES = ["path", "target", "move"] as const;

export type ProgressiveHintPosition = {
  scope: string;
  origin: BoardPosition;
  destination: BoardPosition;
};

export function useProgressiveHint(
  position: ProgressiveHintPosition | null,
  piece: PieceId,
  onCue?: (cue: HintCue | null) => void,
) {
  const scope = position?.scope;
  const [pack, setPack] = useState<{ scope: string; stage: HintCue["stage"] } | null>(null);
  const stageRef = useRef<HintCue["stage"] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentScope = useRef<symbol | null>(null);
  const stage = pack && pack.scope === scope ? pack.stage : null;
  const illuminated = stage ? STAGES.indexOf(stage) + 1 : 0;

  useLayoutEffect(() => {
    currentScope.current = Symbol();
    stageRef.current = null;
    setPack(null);
    return () => {
      currentScope.current = null;
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
      onCue?.(null);
    };
  }, [scope, onCue]);

  function advance() {
    if (!position) return;
    const next = STAGES[(stageRef.current === null ? 0 : STAGES.indexOf(stageRef.current) + 1) % STAGES.length];
    stageRef.current = next;
    const { origin, destination } = position;
    setPack({ scope: position.scope, stage: next });
    if (timer.current !== null) clearTimeout(timer.current);
    if (next === "path") onCue?.({ stage: next, origin });
    else if (next === "target") onCue?.({ stage: next, destination });
    else onCue?.({ stage: next, origin, destination, piece });
    timer.current = setTimeout(() => {
      timer.current = null;
      onCue?.(null);
    }, HINT_CUE_MS[next]);
  }

  function captureScope() {
    const token = currentScope.current;
    return () => token !== null && token === currentScope.current;
  }

  return { stage, illuminated, advance, captureScope };
}

export function HintRing({ illuminated }: { illuminated: number }) {
  return (
    <svg className="progressive-hint-pack-ring" viewBox="0 0 64 64" aria-hidden="true">
      {STAGES.map((segment, index) => (
        <circle
          key={segment}
          cx="32" cy="32" r="29"
          pathLength="300" strokeDasharray="82 218"
          transform={`rotate(${-80 + index * 120} 32 32)`}
          data-lit={index < illuminated}
        />
      ))}
    </svg>
  );
}
