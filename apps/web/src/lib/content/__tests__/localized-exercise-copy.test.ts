import { describe, expect, it } from "vitest";
import { GENERATED_EXERCISES } from "@/lib/game/generated/puzzles.generated";
import { EXERCISE_COPY_ES } from "../exercise-copy-es";
import { localizedExerciseCopy } from "../localized-exercise-copy";

const exercises = Object.values(GENERATED_EXERCISES).flat();

describe("localized shipped exercise copy", () => {
  it("translates every shipped title and objective without changing the exercise", () => {
    for (const exercise of exercises) {
      const before = JSON.stringify(exercise);
      for (const field of ["title", "playerPrompt"] as const) {
        const original = exercise[field];
        if (!original) continue;
        expect(EXERCISE_COPY_ES[exercise.id]?.[field], `${exercise.id}.${field}`).toBeTruthy();
        expect(localizedExerciseCopy(exercise.id, original, "es", field)).not.toBe(original);
        expect(localizedExerciseCopy(exercise.id, original, "en", field)).toBe(original);
      }
      expect(JSON.stringify(exercise)).toBe(before);
    }
  });

  it("keeps overlay edits and unknown IDs instead of showing a stale translation", () => {
    expect(localizedExerciseCopy("rook-1", "New authored title", "es")).toBe("New authored title");
    expect(localizedExerciseCopy("rook-1", "Nuevo objetivo", "es", "playerPrompt")).toBe("Nuevo objetivo");
    expect(localizedExerciseCopy("custom-1", "Mi reto", "es")).toBe("Mi reto");
    expect(localizedExerciseCopy("rook-1", undefined, "es")).toBeUndefined();
  });
});
