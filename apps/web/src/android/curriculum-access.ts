import { badgeRequiredCount } from "@/lib/game/exercises";
import type { Exercise, PieceProgress } from "@/lib/game/types";

export function isAndroidBonus(exercise: Exercise): boolean {
  return exercise.androidAccess === "rewarded";
}

export function androidBadgeRequiredCount(exercises: readonly Exercise[]): number {
  const free = exercises.filter((exercise) => !isAndroidBonus(exercise)).length;
  if (free === exercises.length) return badgeRequiredCount(free);
  // Preserve the launched curriculum's eight completions. Future bonuses do
  // not increase this gate, and a shorter free pool can always satisfy it.
  return Math.min(free, Math.max(8, badgeRequiredCount(free)));
}

export function nextAndroidFreeIndex(
  exercises: readonly Exercise[],
  stars: PieceProgress["stars"],
  fromIndex: number,
): number {
  const unfinished = (exercise: Exercise) => !isAndroidBonus(exercise) && !(stars[exercise.id] > 0);
  const ahead = exercises.findIndex((exercise, index) => index > fromIndex && unfinished(exercise));
  return ahead >= 0 ? ahead : exercises.findIndex((exercise, index) => index < fromIndex && unfinished(exercise));
}

export function resolveAndroidExerciseIndex(
  exercises: readonly Exercise[],
  progress: PieceProgress,
  isUnlocked: (id: string) => boolean,
): number {
  const index = exercises.findIndex((exercise) => exercise.id === progress.currentId);
  const current = exercises[index];
  if (current && (!isAndroidBonus(current) || progress.stars[current.id] > 0 || isUnlocked(current.id))) return index;
  const unfinished = nextAndroidFreeIndex(exercises, progress.stars, -1);
  return unfinished >= 0 ? unfinished : exercises.findIndex((exercise) => !isAndroidBonus(exercise));
}

export function canNavigateAndroidExercise(
  exercises: readonly Exercise[],
  stars: PieceProgress["stars"],
  index: number,
  isUnlocked: (id: string) => boolean,
): boolean {
  const exercise = exercises[index];
  if (!exercise) return false;
  if (stars[exercise.id] > 0) return true;
  if (isAndroidBonus(exercise)) return isUnlocked(exercise.id);
  const latestCore = exercises.reduce(
    (latest, candidate, candidateIndex) =>
      !isAndroidBonus(candidate) && stars[candidate.id] > 0 ? candidateIndex : latest,
    -1,
  );
  const nextCore = exercises.findIndex((candidate, candidateIndex) => candidateIndex > latestCore && !isAndroidBonus(candidate));
  return index <= Math.max(latestCore, nextCore);
}
