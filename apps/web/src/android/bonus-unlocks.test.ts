// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { androidBonusUnlockKey, isAndroidProgressKey, isSyncedAndroidProgressKey } from "./progress-store";

const EXERCISE_ID = "rook-9";
const FIRST_PLAYER = "23287c38-d9b1-4a72-87cd-978d42ddff65";
const SECOND_PLAYER = "fedad3c9-1f6d-4682-8efc-332bec976f00";
const player = vi.hoisted(() => ({ id: "" }));

vi.mock("./identity", () => ({
  getAndroidIdentity: () => ({ id: player.id, nickname: null }),
}));

function mockStore() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: vi.fn(async (key: string, value: string) => {
      values.set(key, value);
      return false;
    }),
  };
}

describe("Android bonus unlocks", () => {
  beforeEach(() => {
    vi.resetModules();
    player.id = FIRST_PLAYER;
  });

  it("uses a supported local-only progress key with a stable player and exercise", () => {
    const key = androidBonusUnlockKey(FIRST_PLAYER, EXERCISE_ID)!;
    expect(isAndroidProgressKey(key)).toBe(true);
    expect(isSyncedAndroidProgressKey(key)).toBe(false);
    expect(androidBonusUnlockKey(FIRST_PLAYER, "invalid:exercise")).toBeNull();
  });

  it("confirms a committed unlocked exercise and reads it after a restart", async () => {
    const store = mockStore();
    const bonus = await import("./bonus-unlocks");
    expect(bonus.canPersistAndroidBonusUnlocks()).toBe(false);
    bonus.configureAndroidBonusUnlocks(store);
    expect(bonus.canPersistAndroidBonusUnlocks()).toBe(true);
    expect(bonus.isAndroidBonusUnlocked(EXERCISE_ID)).toBe(false);
    expect(await bonus.unlockAndroidBonus(EXERCISE_ID)).toBe(true);
    expect(bonus.isAndroidBonusUnlocked(EXERCISE_ID)).toBe(true);
    expect(bonus.isAndroidBonusUnlocked("rook-10")).toBe(false);

    vi.resetModules();
    const restarted = await import("./bonus-unlocks");
    restarted.configureAndroidBonusUnlocks(store);
    expect(restarted.isAndroidBonusUnlocked(EXERCISE_ID)).toBe(true);
    expect(await restarted.unlockAndroidBonus(EXERCISE_ID)).toBe(true);
    expect(store.setItem).toHaveBeenCalledOnce();
  });

  it("rejects a reward associated with a different player and keeps their unlock isolated", async () => {
    const bonus = await import("./bonus-unlocks");
    const store = mockStore();
    bonus.configureAndroidBonusUnlocks(store);
    expect(await bonus.unlockAndroidBonus(EXERCISE_ID, FIRST_PLAYER)).toBe(true);

    player.id = SECOND_PLAYER;
    expect(bonus.isAndroidBonusUnlocked(EXERCISE_ID)).toBe(false);
    expect(await bonus.unlockAndroidBonus("rook-10", FIRST_PLAYER)).toBe(false);
    expect(bonus.hasPendingAndroidBonusUnlock("rook-10", FIRST_PLAYER)).toBe(false);
    expect(store.setItem).toHaveBeenCalledOnce();
  });

  it("retains a failed save so the earned bonus can be retried without another ad", async () => {
    const bonus = await import("./bonus-unlocks");
    const store = mockStore();
    store.setItem.mockRejectedValueOnce(new Error("Storage unavailable"));
    bonus.configureAndroidBonusUnlocks(store);
    expect(await bonus.retryAndroidBonusUnlock(EXERCISE_ID)).toBe(false);
    expect(await bonus.unlockAndroidBonus(EXERCISE_ID)).toBe(false);
    expect(bonus.isAndroidBonusUnlocked(EXERCISE_ID)).toBe(false);
    expect(bonus.hasPendingAndroidBonusUnlock(EXERCISE_ID)).toBe(true);
    expect(await bonus.retryAndroidBonusUnlock(EXERCISE_ID)).toBe(true);
    expect(bonus.hasPendingAndroidBonusUnlock(EXERCISE_ID)).toBe(false);
    expect(bonus.isAndroidBonusUnlocked(EXERCISE_ID)).toBe(true);
  });

  it("coalesces duplicate writes while retaining a concurrent reward for a different exercise", async () => {
    const bonus = await import("./bonus-unlocks");
    const store = mockStore();
    bonus.configureAndroidBonusUnlocks(store);
    await expect(Promise.all([
      bonus.unlockAndroidBonus(EXERCISE_ID),
      bonus.unlockAndroidBonus(EXERCISE_ID),
      bonus.unlockAndroidBonus("rook-10"),
    ])).resolves.toEqual([true, true, true]);
    expect(store.setItem).toHaveBeenCalledTimes(2);
    expect(bonus.isAndroidBonusUnlocked(EXERCISE_ID)).toBe(true);
    expect(bonus.isAndroidBonusUnlocked("rook-10")).toBe(true);
  });
});
