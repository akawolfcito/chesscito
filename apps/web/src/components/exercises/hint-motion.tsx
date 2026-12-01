import { cellCenter, trailDartPoints } from "@/lib/game/board-geometry";
import type { BoardPosition, PieceId } from "@/lib/game/types";

export type HintCue =
  | { stage: "path"; origin: BoardPosition }
  | { stage: "target"; destination: BoardPosition }
  | { stage: "move"; origin: BoardPosition; destination: BoardPosition; piece: PieceId };

export const HINT_CUE_MS: Record<HintCue["stage"], number> = {
  path: 2500,
  target: 2500,
  move: 3500,
};

export function HintMotion({ cue }: { cue: Exclude<HintCue, { stage: "target" }> }) {
  const from = cellCenter(cue.origin.file, cue.origin.rank);

  if (cue.stage === "path") {
    // Two contrast edges keep the origin alone distinguishable over both tile colors.
    return (
      <svg className="playhub-board-trail progressive-hint-motion progressive-hint-motion--path"
        viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" data-hint-stage="path">
        <g className="progressive-hint-origin-ring">
          <rect x={from.x - 5.4} y={from.y - 5.4} width="10.8" height="10.8" rx="2" />
          <circle cx={from.x} cy={from.y} r="4.65" />
        </g>
      </svg>
    );
  }

  const to = cellCenter(cue.destination.file, cue.destination.rank);
  // Dashes mark the knight's jump without asserting an intermediate legal square.
  const bend = cue.piece === "knight"
    ? Math.abs(from.x - to.x) > Math.abs(from.y - to.y)
      ? { x: to.x, y: from.y }
      : { x: from.x, y: to.y }
    : null;
  const arrow = trailDartPoints(bend ?? from, to);

  return (
    <svg className="playhub-board-trail progressive-hint-motion progressive-hint-motion--move"
      viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" data-hint-stage="move">
      {bend && (
        <polyline points={`${from.x},${from.y} ${bend.x},${bend.y}`} fill="none" strokeDasharray="1.4 2.2" />
      )}
      {arrow && <polygon points={arrow} />}
      <circle cx={from.x} cy={from.y} r="5" />
    </svg>
  );
}
