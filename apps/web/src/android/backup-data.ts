import { EXERCISES, PLAYABLE_PIECES } from "@/lib/game/exercises";
import type { PieceId, PieceProgress } from "@/lib/game/types";
import { validateNickname } from "@/lib/identity/identity-lite";
import {
  dailyProgressStorageKey,
  milestoneStorageKey,
  pieceProgressStorageKey,
} from "@/lib/lite-progress-storage";
import {
  isUtcFocusDate,
  parseFocusAggregate,
  readFocusHistory,
  restoreFocusHistory,
  type FocusAggregate,
} from "@/lib/daily/focus-history";
import type { AndroidIdentity } from "./identity";
import type { AndroidProgressChange } from "./progress-store";

type ExerciseBackup = { piece: PieceId; exercise_id: string; stars: number };
type LegacyFocusBackup = { last_completed_date: string; streak: number; total_completed: number };

type BackupProjection = {
  exercises: ExerciseBackup[];
  focus_days: string[];
  legacy_focus: LegacyFocusBackup | null;
  first_great_session: boolean;
};

const PREFIX = /^chesscito:(?:lite:[a-zA-Z0-9_-]{1,64}:)?/;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EXERCISE_ID = /^[a-zA-Z0-9_-]{1,80}$/;
const PIECES = new Set<string>(PLAYABLE_PIECES);

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function parseRow(change: AndroidProgressChange) {
  if (change.value === null) return null;
  try {
    return object(JSON.parse(change.value));
  } catch {
    return null;
  }
}

function toLegacyBackup(aggregate: FocusAggregate): LegacyFocusBackup {
  return {
    last_completed_date: aggregate.lastCompletedDate,
    streak: aggregate.streak,
    total_completed: aggregate.totalCompleted,
  };
}

export function projectAndroidBackup(changes: AndroidProgressChange[]): BackupProjection {
  const exercises = new Map<string, ExerciseBackup>();
  const focusDays = new Set<string>();
  let legacyFocus: FocusAggregate | undefined;
  let firstGreatSession = false;

  for (const change of changes) {
    if (!PREFIX.test(change.key)) continue;
    const key = change.key.replace(PREFIX, "");
    if (key !== "daily-progress" && key !== "milestones" && !key.startsWith("progress:")) continue;
    const record = parseRow(change);
    if (!record) continue;

    if (key === "daily-progress") {
      const history = readFocusHistory(record);
      history.focusDays.forEach((date) => focusDays.add(date));
      if (history.legacyFocus &&
        (!legacyFocus || history.legacyFocus.totalCompleted > legacyFocus.totalCompleted ||
          (history.legacyFocus.totalCompleted === legacyFocus.totalCompleted &&
            history.legacyFocus.lastCompletedDate < legacyFocus.lastCompletedDate))) {
        legacyFocus = history.legacyFocus;
      }
    } else if (key === "milestones") {
      const earned = object(object(record.events)?.["first-great-session"]);
      firstGreatSession ||= record.restoredFirstGreatSession === true || earned?.id === "first-great-session";
    } else if (key.startsWith("progress:")) {
      const value = key.slice("progress:".length);
      if (!PIECES.has(value)) continue;
      const piece = value as PieceId;
      const stars = object(record.stars);
      if (!stars) continue;
      for (const { id } of EXERCISES[piece]) {
        const earned = stars[id];
        if (typeof earned !== "number" || !Number.isInteger(earned) || earned < 1 || earned > 3) continue;
        const key = piece + ":" + id;
        const current = exercises.get(key);
        if (!current || current.stars < earned) exercises.set(key, { piece, exercise_id: id, stars: earned });
      }
    }
  }

  return {
    exercises: [...exercises.values()].sort((a, b) => a.exercise_id.localeCompare(b.exercise_id)),
    focus_days: [...focusDays].sort(),
    legacy_focus: legacyFocus ? toLegacyBackup(legacyFocus) : null,
    first_great_session: firstGreatSession,
  };
}

export function decodeAndroidBackup(value: unknown): { identity: AndroidIdentity; changes: AndroidProgressChange[] } | null {
  const remote = object(value);
  if (!remote || typeof remote.player_id !== "string" || !UUID_V4.test(remote.player_id) ||
    !Array.isArray(remote.exercises) || !Array.isArray(remote.focus_days) ||
    typeof remote.first_great_session !== "boolean") return null;

  const nickname = typeof remote.nickname === "string" ? validateNickname(remote.nickname) : null;
  if (remote.nickname !== null && !nickname?.ok) return null;

  const stars = new Map<PieceId, Record<string, number>>();
  for (const unknownExercise of remote.exercises) {
    const exercise = object(unknownExercise);
    if (!exercise || typeof exercise.piece !== "string" || !PIECES.has(exercise.piece) ||
      typeof exercise.exercise_id !== "string" || !EXERCISE_ID.test(exercise.exercise_id) ||
      typeof exercise.stars !== "number" || !Number.isInteger(exercise.stars) ||
      exercise.stars < 1 || exercise.stars > 3) return null;
    const piece = exercise.piece as PieceId;
    const ranks = stars.get(piece) ?? Object.create(null) as Record<string, number>;
    const id = exercise.exercise_id;
    ranks[id] = Math.max(ranks[id] ?? 0, exercise.stars);
    stars.set(piece, ranks);
  }

  const focusDays = remote.focus_days.filter(isUtcFocusDate);
  if (focusDays.length !== remote.focus_days.length) return null;
  const legacy = object(remote.legacy_focus);
  const legacyFocus = legacy ? parseFocusAggregate({
    lastCompletedDate: legacy.last_completed_date,
    streak: legacy.streak,
    totalCompleted: legacy.total_completed,
  }) : null;
  if (remote.legacy_focus !== null && !legacyFocus) return null;

  const changes: AndroidProgressChange[] = [];
  for (const [piece, ranks] of stars) {
    const progress: PieceProgress = { piece, currentId: null, stars: ranks };
    changes.push({ key: pieceProgressStorageKey(piece), revision: 1, value: JSON.stringify(progress) });
  }
  if (focusDays.length || legacyFocus) {
    changes.push({
      key: dailyProgressStorageKey(),
      revision: 1,
      value: JSON.stringify(restoreFocusHistory(focusDays, legacyFocus)),
    });
  }
  if (remote.first_great_session) {
    changes.push({
      key: milestoneStorageKey(),
      revision: 1,
      value: JSON.stringify({ version: 1, events: {}, dailyDate: null, restoredFirstGreatSession: true }),
    });
  }

  return { identity: { id: remote.player_id, nickname: nickname?.ok ? nickname.value : null }, changes };
}

/** Payload shared by Android and conventional Web for the existing Learn RPC. */
export function learnBackupWriteArgs(
  player: AndroidIdentity,
  changes: AndroidProgressChange[],
  nicknameChanged: boolean,
) {
  const projected = projectAndroidBackup(changes);
  return {
    p_player: player.id,
    p_nickname: player.nickname,
    p_nickname_changed: nicknameChanged && player.nickname !== null,
    p_exercises: projected.exercises,
    p_focus_days: projected.focus_days,
    p_legacy_focus: projected.legacy_focus,
    p_first_great_session: projected.first_great_session,
  };
}
