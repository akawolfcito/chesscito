import { arePositionsEqual, getValidTargets } from "@/lib/game/board";
import { computeExerciseBfs } from "@/lib/game/exercise-bfs";
import { exerciseTargets, sweepTargetKey } from "@/lib/game/targets";
import type { BoardPosition, Exercise, PieceId } from "@/lib/game/types";

export type ExerciseHintResult =
  | { kind: "move"; destination: BoardPosition; movesLeft: number }
  | { kind: "restart" }
  | { kind: "unavailable" };

const MAX_SWEEP_TARGETS = 5;
const BOARD_SQUARES = 64;

/** A shortest legal next move for the ordinary exercise board, using THIS attempt's state. */
export function computeExerciseHint(
  piece: PieceId,
  exercise: Exercise,
  position: BoardPosition,
  pending: readonly BoardPosition[],
  captured: readonly BoardPosition[] = [],
): ExerciseHintResult {
  // Threats and promotion choices belong to different board contracts.
  if (!pending.length || pending.length > MAX_SWEEP_TARGETS || exercise.enemies?.length || exercise.mission) {
    return { kind: "unavailable" };
  }

  const capturedKeys = new Set(captured.map(sweepTargetKey));
  const captureTargets = exercise.captureTargets?.filter((target) => !capturedKeys.has(sweepTargetKey(target)));
  // A pawn always advances, so a capture taken on a searched path cannot
  // affect later moves. Other practice pieces ignore the capture allow-list.
  if (exerciseTargets(exercise).length === 1 && pending.length === 1 && arePositionsEqual(pending[0], exercise.targetPos)) {
    if (arePositionsEqual(position, exercise.targetPos)) return { kind: "unavailable" };
    // A position-only search has at most 64 nodes.
    const route = computeExerciseBfs(piece, { ...exercise, startPos: position, captureTargets }, BOARD_SQUARES);
    return route
      ? { kind: "move", destination: route.firstStep, movesLeft: route.optimalMoves }
      : { kind: "restart" };
  }

  // Each landing collects at most one star. Position alone cannot tell
  // whether the player still needs a star on a previously visited square.
  const goalBits = new Map(pending.map((target, index) => [sweepTargetKey(target), 1 << index]));
  const allRemaining = (1 << pending.length) - 1;
  const visited = new Set<string>([`${sweepTargetKey(position)}:${allRemaining}`]);
  const movesBySquare = new Map<string, BoardPosition[]>();
  const queue: Array<{
    position: BoardPosition;
    remaining: number;
    depth: number;
    first: BoardPosition | null;
  }> = [{ position, remaining: allRemaining, depth: 0, first: null }];

  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const node = queue[cursor];
    const squareKey = sweepTargetKey(node.position);
    let moves = movesBySquare.get(squareKey);
    if (!moves) {
      moves = getValidTargets(piece, node.position, exercise.obstacles, exercise.isCapture, captureTargets, exercise.targetPos);
      movesBySquare.set(squareKey, moves);
    }
    for (const move of moves) {
      const moveKey = sweepTargetKey(move);
      const remaining = node.remaining & ~(goalBits.get(moveKey) ?? 0);
      const first = node.first ?? move;
      if (remaining === 0) return { kind: "move", destination: first, movesLeft: node.depth + 1 };
      const stateKey = `${moveKey}:${remaining}`;
      if (visited.has(stateKey)) continue;
      visited.add(stateKey);
      queue.push({ position: move, remaining, depth: node.depth + 1, first });
    }
  }
  return { kind: "restart" };
}
