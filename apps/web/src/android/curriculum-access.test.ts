import { describe, expect, it } from "vitest";
import { EXERCISES } from "@/lib/game/exercises";
import type { PieceId, PieceProgress } from "@/lib/game/types";
import {
  androidBadgeRequiredCount, canNavigateAndroidExercise, isAndroidBonus,
  nextAndroidFreeIndex, resolveAndroidExerciseIndex,
} from "./curriculum-access";

const pieces = Object.keys(EXERCISES) as PieceId[];
const notUnlocked = () => false;

describe("Android curriculum access", () => {
  it.each(pieces)("%s has eight free exercises and grants mastery without bonus access", (piece) => {
    const exercises = EXERCISES[piece];
    const bonus = exercises.filter(isAndroidBonus);
    const stars: PieceProgress["stars"] = {};
    expect(exercises).toHaveLength(10);
    expect(bonus).toHaveLength(2);
    expect(androidBadgeRequiredCount(exercises)).toBe(8);
    expect(androidBadgeRequiredCount([...exercises, { ...bonus[0], id: "future-bonus" }])).toBe(8);
    let index = nextAndroidFreeIndex(exercises, stars, -1);
    while (index >= 0) {
      expect(canNavigateAndroidExercise(exercises, stars, index, notUnlocked)).toBe(true);
      expect(isAndroidBonus(exercises[index])).toBe(false);
      stars[exercises[index].id] = 3;
      index = nextAndroidFreeIndex(exercises, stars, index);
    }
    expect(Object.values(stars)).toHaveLength(8);
    expect(bonus.every((exercise) => stars[exercise.id] === undefined)).toBe(true);
  });

  it("rejects a saved cursor on a locked bonus and accepts historical or newly unlocked bonuses", () => {
    const piece = "rook";
    const pool = EXERCISES[piece];
    const index = pool.findIndex(isAndroidBonus);
    const id = pool[index].id;
    const cursor = { piece, currentId: id, stars: {} } satisfies PieceProgress;
    expect(resolveAndroidExerciseIndex(pool, cursor, notUnlocked)).toBe(0);
    expect(canNavigateAndroidExercise(pool, cursor.stars, index, notUnlocked)).toBe(false);
    const historical = { ...cursor, stars: { [id]: 2 } };
    expect(resolveAndroidExerciseIndex(pool, historical, notUnlocked)).toBe(index);
    expect(canNavigateAndroidExercise(pool, historical.stars, index, notUnlocked)).toBe(true);
    const unlocked = (candidate: string) => candidate === id;
    expect(canNavigateAndroidExercise(pool, cursor.stars, index, unlocked)).toBe(true);
    expect(resolveAndroidExerciseIndex(pool, cursor, unlocked)).toBe(index);
  });
});
