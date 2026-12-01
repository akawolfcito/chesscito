import { describe, expect, it } from "vitest";
import { computeAndroidExerciseHint } from "@/android/exercise-hint";
import { getValidTargets } from "@/lib/game/board";
import { computeExerciseBfs } from "@/lib/game/exercise-bfs";
import { EXERCISES, PLAYABLE_PIECES } from "@/lib/game/exercises";
import { collectAt, startSweepRun } from "@/lib/game/sweep-run";
import { exerciseTargets, sweepTargetKey } from "@/lib/game/targets";
import type { BoardPosition, Exercise, PieceId } from "@/lib/game/types";

function square(name: string): BoardPosition {
  return { file: name.charCodeAt(0) - "a".charCodeAt(0), rank: Number(name[1]) - 1 };
}

function exerciseById(piece: PieceId, id: string): Exercise {
  const exercise = EXERCISES[piece].find((entry) => entry.id === id);
  if (!exercise) throw new Error(`Missing fixture ${id}`);
  return exercise;
}

function legalMoves(piece: PieceId, exercise: Exercise, position: BoardPosition) {
  return getValidTargets(piece, position, exercise.obstacles, exercise.isCapture, exercise.captureTargets, exercise.targetPos);
}

describe("Android live exercise hint", () => {
  it("solves rook-1 and recomputes rook-2 where the old suggestion goes stale", () => {
    const rook1 = exerciseById("rook", "rook-1");
    expect(computeAndroidExerciseHint("rook", rook1, rook1.startPos, exerciseTargets(rook1)))
      .toEqual({ kind: "move", destination: square("h4"), movesLeft: 1 });

    const rook2 = exerciseById("rook", "rook-2");
    const initial = startSweepRun(rook2);
    const afterMove = square("f2");
    expect(legalMoves("rook", rook2, rook2.startPos)).toContainEqual(afterMove);
    const stale = computeExerciseBfs("rook", rook2)?.firstStep;
    expect(stale).toEqual(square("e8"));
    expect(legalMoves("rook", rook2, afterMove)).not.toContainEqual(stale);
    const live = computeAndroidExerciseHint("rook", rook2, afterMove, initial.remaining);
    expect(live.kind).toBe("move");
    if (live.kind !== "move") throw new Error("Expected live move");
    expect(legalMoves("rook", rook2, afterMove)).toContainEqual(live.destination);
    expect(live.movesLeft).toBe(4);
  });

  it("continues a sweep after the primary target is collected and restores it on retry", () => {
    const exercise = exerciseById("rook", "rook-2");
    const initial = startSweepRun(exercise);
    const afterFirst = collectAt(initial, exercise, exercise.targetPos);

    expect(computeAndroidExerciseHint("rook", exercise, exercise.targetPos, afterFirst.remaining))
      .toEqual({ kind: "move", destination: square("b8"), movesLeft: 2 });
    expect(computeAndroidExerciseHint("rook", exercise, exercise.targetPos, [...afterFirst.remaining].reverse()))
      .toEqual(computeAndroidExerciseHint("rook", exercise, exercise.targetPos, afterFirst.remaining));
    expect(computeAndroidExerciseHint("rook", exercise, exercise.startPos, startSweepRun(exercise).remaining))
      .toEqual({ kind: "move", destination: square("e8"), movesLeft: 3 });
  });

  it("uses a legal L-shaped jump from the edge and respects diagonal blockers", () => {
    const knight = exerciseById("knight", "knight-2");
    const fromEdge = computeAndroidExerciseHint("knight", knight, knight.startPos, exerciseTargets(knight));
    expect(fromEdge.kind).toBe("move");
    if (fromEdge.kind !== "move") throw new Error("Expected an edge jump");
    expect(legalMoves("knight", knight, knight.startPos)).toContainEqual(fromEdge.destination);

    const bishop = { ...exerciseById("bishop", "bishop-1"), obstacles: [square("b2")] };
    expect(computeAndroidExerciseHint("bishop", bishop, bishop.startPos, [bishop.targetPos]))
      .toEqual({ kind: "restart" });
  });

  it("distinguishes available captures from irreversible pawn dead ends", () => {
    const exercise = exerciseById("pawn", "pawn-9");
    expect(computeAndroidExerciseHint("pawn", exercise, square("d4"), [exercise.targetPos]))
      .toEqual({ kind: "move", destination: square("e5"), movesLeft: 1 });
    expect(computeAndroidExerciseHint("pawn", exercise, square("d5"), [exercise.targetPos]))
      .toEqual({ kind: "restart" });

    const captureChain = exerciseById("pawn", "pawn-8");
    expect(computeAndroidExerciseHint("pawn", captureChain, square("d3"), [captureChain.targetPos], [square("d3")]))
      .toEqual({ kind: "move", destination: square("e4"), movesLeft: 2 });
  });

  it("can recommend a standard promotion landing, but avoids the special promotion contract", () => {
    const pawn = exerciseById("pawn", "pawn-10");
    expect(computeAndroidExerciseHint("pawn", pawn, square("f7"), [pawn.targetPos]))
      .toEqual({ kind: "move", destination: square("f8"), movesLeft: 1 });
    expect(computeAndroidExerciseHint("pawn", pawn, pawn.targetPos, []))
      .toEqual({ kind: "unavailable" });
    expect(computeAndroidExerciseHint("pawn", { ...pawn, mission: { promoteTo: "knight" } }, square("f7"), [pawn.targetPos]))
      .toEqual({ kind: "unavailable" });
  });

  it("explores every exercise up to three legal moves or until the attempt ends", () => {
    const maxDepth = 3;
    let exercises = 0;
    let multistepExercises = 0;
    let states = 0;
    let recommended = 0;
    let restart = 0;
    let staleMulti = 0;
    let staleAtFirstMove = 0;
    for (const piece of PLAYABLE_PIECES) {
      for (const exercise of EXERCISES[piece]) {
        const summary = `${piece}/${exercise.id}`;
        const legacy = computeExerciseBfs(piece, exercise)?.firstStep;
        const isMultistep = exercise.optimalMoves > 1;
        const initial = startSweepRun(exercise);
        expect(computeAndroidExerciseHint(piece, exercise, exercise.startPos, initial.remaining), summary)
          .toMatchObject({ kind: "move", movesLeft: exercise.optimalMoves });

        exercises += 1;
        if (isMultistep) multistepExercises += 1;
        const queue = [{ position: exercise.startPos, run: initial, depth: 0 }];
        const visited = new Set<string>();
        let sawStale = false;
        let sawStaleAtFirstMove = false;
        for (let cursor = 0; cursor < queue.length; cursor += 1) {
          const { position, run, depth } = queue[cursor];
          const squareKey = sweepTargetKey(position);
          const stateKey = `${squareKey}:${[...run.collectedKeys].sort().join(";")}`;
          if (visited.has(stateKey) || run.isComplete) continue;
          visited.add(stateKey);
          states += 1;

          const moves = legalMoves(piece, exercise, position);
          const hint = computeAndroidExerciseHint(piece, exercise, position, run.remaining);
          if (hint.kind === "move") {
            recommended += 1;
            if (depth > 0 && legacy && !moves.some((move) => sweepTargetKey(move) === sweepTargetKey(legacy))) {
              sawStale = true;
              if (depth === 1) sawStaleAtFirstMove = true;
            }
            expect(sweepTargetKey(hint.destination), summary).not.toEqual(squareKey);
            expect(moves, summary).toContainEqual(hint.destination);
            const nextRun = collectAt(run, exercise, hint.destination);
            if (nextRun.isComplete) {
              expect(hint.movesLeft, summary).toBe(1);
            } else {
              expect(computeAndroidExerciseHint(piece, exercise, hint.destination, nextRun.remaining), summary)
                .toMatchObject({ kind: "move", movesLeft: hint.movesLeft - 1 });
            }
          } else {
            restart += 1;
            expect(hint, summary).toEqual({ kind: "restart" });
            expect(piece, summary).toBe("pawn");
            // The real attempt is locked once the pawn can no longer reach its target.
            continue;
          }

          if (depth >= maxDepth || (depth > 0 && exercise.optimalMoves === 1)) continue;
          for (const move of moves) {
            queue.push({ position: move, run: collectAt(run, exercise, move), depth: depth + 1 });
          }
        }
        if (isMultistep && sawStale) staleMulti += 1;
        if (isMultistep && sawStaleAtFirstMove) staleAtFirstMove += 1;
      }
    }
    expect(exercises).toBe(60);
    expect(multistepExercises).toBe(52);
    expect(staleMulti).toBeGreaterThan(45);
    expect(recommended).toBeGreaterThan(0);
    expect(restart).toBeGreaterThan(0);
    console.info({ exercises, multistepExercises, staleMulti, staleAtFirstMove, states, recommended, restart, maxDepth });
  });
});
