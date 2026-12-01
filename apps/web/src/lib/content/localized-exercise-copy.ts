import { GENERATED_EXERCISES, GENERATED_LABYRINTHS } from "@/lib/game/generated/puzzles.generated";
import { EXERCISE_COPY_ES } from "./exercise-copy-es";

const baseline = new Map(
  [...Object.values(GENERATED_EXERCISES).flat(), ...Object.values(GENERATED_LABYRINTHS).flat()]
    .map((exercise) => [exercise.id, exercise]),
);

/** Translate shipped copy only. Preserve newer authoring/overlay text and unknown IDs. */
export function localizedExerciseCopy(
  id: string,
  text: string | undefined,
  locale: string,
  field: "title" | "playerPrompt" = "title",
): string | undefined {
  if (locale !== "es" || !text) return text;
  const original = baseline.get(id)?.[field];
  return original === text ? EXERCISE_COPY_ES[id]?.[field] ?? text : text;
}
