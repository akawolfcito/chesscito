import { getAndroidIdentity } from "./identity";
import { ANDROID_BONUS_UNLOCKED_VALUE, androidBonusUnlockKey, type AndroidProgressStore } from "./progress-store";

type BonusStore = Pick<AndroidProgressStore, "getItem" | "setItem">;

let store: BonusStore | undefined;
const pending = new Set<string>();
const writes = new Map<string, Promise<boolean>>();

export function configureAndroidBonusUnlocks(progress: BonusStore): void {
  store = progress;
}

export function canPersistAndroidBonusUnlocks(): boolean {
  return store !== undefined;
}

function currentKey(exerciseId: string, expectedPlayerId?: string): string | null {
  const { id } = getAndroidIdentity();
  if (expectedPlayerId !== undefined && expectedPlayerId !== id) return null;
  return androidBonusUnlockKey(id, exerciseId);
}

export function isAndroidBonusUnlocked(exerciseId: string, expectedPlayerId?: string): boolean {
  const key = currentKey(exerciseId, expectedPlayerId);
  return key !== null && store?.getItem(key) === ANDROID_BONUS_UNLOCKED_VALUE;
}

export function hasPendingAndroidBonusUnlock(exerciseId: string, expectedPlayerId?: string): boolean {
  const key = currentKey(exerciseId, expectedPlayerId);
  return key !== null && pending.has(key);
}

async function commitUnlock(key: string): Promise<boolean> {
  const progress = store;
  if (!progress) return false;
  if (progress.getItem(key) === ANDROID_BONUS_UNLOCKED_VALUE) {
    pending.delete(key);
    return true;
  }

  const existing = writes.get(key);
  if (existing) return existing;

  const write = (async () => {
    // A false return from the progress store means no cloud upload is needed.
    // Resolving the transaction is what confirms the local unlock.
    await progress.setItem(key, ANDROID_BONUS_UNLOCKED_VALUE);
    pending.delete(key);
    return true;
  })().catch(() => false).finally(() => { writes.delete(key); });
  writes.set(key, write);
  return write;
}

/** Record an earned reward once, retaining it for a local retry if the save fails. */
export async function unlockAndroidBonus(exerciseId: string, expectedPlayerId?: string): Promise<boolean> {
  const key = currentKey(exerciseId, expectedPlayerId);
  if (!key) return false;
  pending.add(key);
  return commitUnlock(key);
}

export async function retryAndroidBonusUnlock(exerciseId: string, expectedPlayerId?: string): Promise<boolean> {
  const key = currentKey(exerciseId, expectedPlayerId);
  return key !== null && pending.has(key) && commitUnlock(key);
}
