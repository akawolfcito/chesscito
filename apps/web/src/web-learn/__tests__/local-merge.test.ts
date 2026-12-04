import { expect, it } from "vitest";
import { mergeLearningRecord } from "../local-merge";
import { learnBackupWriteArgs } from "@/android/backup-data";
import { ANDROID_IDENTITY_KEY, androidBonusUnlockKey } from "@/android/progress-store";

it("merges best stars and unique Focus days while preserving the selected exercise", () => {
  const rook = mergeLearningRecord("chesscito:progress:rook",
    JSON.stringify({ currentId: "second", stars: { first: 3, second: 1 } }),
    JSON.stringify({ currentId: null, stars: { first: 2, second: 3, third: 1 } }),
  );
  expect(JSON.parse(rook!)).toMatchObject({ currentId: "second", stars: { first: 3, second: 3, third: 1 } });
  const focus = mergeLearningRecord("chesscito:daily-progress",
    JSON.stringify({ focusDays: ["2026-11-01", "2026-11-02"] }),
    JSON.stringify({ focusDays: ["2026-11-02", "2026-11-03"] }),
  );
  expect(JSON.parse(focus!)).toMatchObject({ totalCompleted: 3, streak: 3 });
});

it("uses the shared RPC payload and leaves BONUS, preferences and wallet data local", () => {
  const id = "12345678-1234-4123-9123-123456789123";
  const args = learnBackupWriteArgs({ id, nickname: "Practice Rook" }, [
    { key: androidBonusUnlockKey(id, "rook-bonus")!, value: "1", revision: 1 },
    { key: "wallet", value: "local", revision: 1 },
    { key: "chesscito:android:locale:v1", value: "es", revision: 1 },
    { key: ANDROID_IDENTITY_KEY, value: JSON.stringify({ id, nickname: "Practice Rook" }), revision: 1 },
  ], true);
  expect(args).toEqual({
    p_player: id, p_nickname: "Practice Rook", p_nickname_changed: true,
    p_exercises: [], p_focus_days: [], p_legacy_focus: null, p_first_great_session: false,
  });
});
