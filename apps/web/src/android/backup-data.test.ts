import { afterEach, describe, expect, it, vi } from "vitest";
import { getDailyProgress, recordDailyCompletion } from "@/lib/daily/progress";
import { EXERCISES } from "@/lib/game/exercises";
import { hasFirstGreatSession } from "@/lib/progression/types";
import { parseMilestoneStore } from "@/lib/progression/milestone-storage";
import { decodeAndroidBackup, projectAndroidBackup } from "./backup-data";
import type { AndroidProgressChange } from "./progress-store";

vi.mock("@/lib/runtime-platform", () => ({ IS_LOCAL_LEARN: true }));

const PLAYER_ID = "00000000-0000-4000-8000-000000000001";
const ROOK_EXERCISE = EXERCISES.rook[0].id;
const FOCUS_KEY = "chesscito:daily-progress";

function localRow(key: string, value: unknown): AndroidProgressChange {
  return { key, value: JSON.stringify(value), revision: 9 };
}

const remoteProfile = {
  player_id: PLAYER_ID,
  nickname: "Rook Scout",
  exercises: [],
  focus_days: [],
  legacy_focus: null,
  first_great_session: false,
};

afterEach(() => {
  localStorage.clear();
});

describe("Android backup data", () => {
  it("uploads only authored exercise identifiers, earned stars and the permanent trophy flag", () => {
    const result = projectAndroidBackup([
      localRow("chesscito:progress:rook", {
        currentId: ROOK_EXERCISE,
        stars: { [ROOK_EXERCISE]: 2, "retired-fixture": 3 },
        bestMoves: { [ROOK_EXERCISE]: 6 },
        duration: 83,
      }),
      localRow("chesscito:lite:updated:progress:rook", {
        stars: { [ROOK_EXERCISE]: 3 },
      }),
      localRow("chesscito:labyrinth-best:rook", { "lab-fixture": 6 }),
      localRow("chesscito:play:tactics:v1", { totalCompleted: 2 }),
      localRow("chesscito:daily-stars", { stars: 18 }),
      localRow("chesscito:milestones", {
        events: { "first-great-session": { id: "first-great-session", earnedAt: "2026-11-28T12:30:00Z" } },
      }),
    ]);
    expect(result).toEqual({
      exercises: [{ piece: "rook", exercise_id: ROOK_EXERCISE, stars: 3 }],
      focus_days: [],
      legacy_focus: null,
      first_great_session: true,
    });
  });

  it("recognizes completed legacy streak days without guessing gaps", () => {
    expect(projectAndroidBackup([
      localRow(FOCUS_KEY, { lastCompletedDate: "2026-11-27", streak: 2, totalCompleted: 7 }),
    ])).toEqual({
      exercises: [],
      focus_days: ["2026-11-26", "2026-11-27"],
      legacy_focus: { last_completed_date: "2026-11-27", streak: 2, total_completed: 7 },
      first_great_session: false,
    });
    expect(projectAndroidBackup([
      localRow(FOCUS_KEY, { lastCompletedDate: "2024-03-01", streak: 3, totalCompleted: 3 }),
    ])).toMatchObject({ focus_days: ["2024-02-28", "2024-02-29", "2024-03-01"], legacy_focus: null });
  });

  it("records actual post-migration days in the same Android progress record", () => {
    localStorage.setItem(FOCUS_KEY, JSON.stringify({
      lastCompletedDate: "2026-11-25", streak: 1, totalCompleted: 8,
    }));
    recordDailyCompletion("2026-11-27");
    recordDailyCompletion("2026-11-28");
    recordDailyCompletion("2026-11-28");
    recordDailyCompletion("2026-11-26");
    const local = getDailyProgress();
    expect(local).toMatchObject({ lastCompletedDate: "2026-11-28", streak: 2, totalCompleted: 10 });
    expect(projectAndroidBackup([localRow(FOCUS_KEY, local)])).toMatchObject({
      focus_days: ["2026-11-25", "2026-11-27", "2026-11-28"],
      legacy_focus: { last_completed_date: "2026-11-25", streak: 1, total_completed: 8 },
    });
  });

  it("restores IndexedDB shape with preserved legacy total and a trophy without a fabricated event", () => {
    const result = decodeAndroidBackup({
      ...remoteProfile,
      exercises: [{ piece: "rook", exercise_id: ROOK_EXERCISE, stars: 2 }],
      focus_days: ["2026-11-26", "2026-11-27", "2026-11-29"],
      legacy_focus: { last_completed_date: "2026-11-27", streak: 2, total_completed: 7 },
      first_great_session: true,
    });
    expect(result?.identity).toEqual({ id: PLAYER_ID, nickname: "Rook Scout" });
    const changes = new Map(result?.changes.map(({ key, value }) => [key, value]));
    expect(JSON.parse(changes.get("chesscito:progress:rook")!)).toEqual({
      piece: "rook", currentId: null, stars: { [ROOK_EXERCISE]: 2 },
    });
    expect(JSON.parse(changes.get(FOCUS_KEY)!)).toMatchObject({
      lastCompletedDate: "2026-11-29", streak: 1, totalCompleted: 8,
      focusDays: ["2026-11-26", "2026-11-27", "2026-11-29"],
    });
    const milestones = parseMilestoneStore(changes.get("chesscito:milestones")!);
    expect(milestones.events).toEqual({});
    expect(hasFirstGreatSession(milestones)).toBe(true);
  });

  it("refuses invalid remote identity, dates and stars without building partial writes", () => {
    expect(decodeAndroidBackup({ ...remoteProfile, player_id: "not-a-uuid" })).toBeNull();
    expect(decodeAndroidBackup({ ...remoteProfile, nickname: "system" })).toBeNull();
    expect(decodeAndroidBackup({ ...remoteProfile, focus_days: ["2026-02-29"] })).toBeNull();
    expect(decodeAndroidBackup({
      ...remoteProfile,
      exercises: [{ piece: "rook", exercise_id: ROOK_EXERCISE, stars: 0 }],
    })).toBeNull();
  });
});
