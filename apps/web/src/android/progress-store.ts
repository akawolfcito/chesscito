import { projectAndroidBackup } from "./backup-data";

const DB_NAME = "chesscito-learn";
const PROGRESS = "progress";
const AUTH = "auth";
const BATCH_SIZE = 20;
export const ANDROID_BONUS_UNLOCKED_VALUE = "1";
export const ANDROID_IDENTITY_KEY = "chesscito:android:profile-backup";

const SYNC_KEY = /^chesscito:(?:lite:[a-zA-Z0-9_-]{1,64}:)?(?:progress:(?:rook|bishop|knight|pawn|queen|king)|daily-progress|milestones)$/;
const LOCAL_KEY = /^chesscito:(?:lite:[a-zA-Z0-9_-]{1,64}:)?(?:labyrinth-best:(?:rook|bishop|knight|pawn|queen|king)|training-content:(?:rook|bishop|knight|pawn|queen|king)|daily-session|daily-stars|streak-nudge|milestones(?:-seeded)?)$/;
const BONUS_UNLOCK_KEY = /^chesscito:android:bonus:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}:[a-z0-9_-]{1,80}$/i;
const EXTRA_LOCAL_KEYS = new Set(["chesscito:play:tactics:v1", "chesscito:mini-arena-best", "chesscito:streak"]);

export function androidBonusUnlockKey(playerId: string, exerciseId: string): string | null {
  const key = `chesscito:android:bonus:${playerId.toLowerCase()}:${exerciseId}`;
  return BONUS_UNLOCK_KEY.test(key) ? key : null;
}

export function isSyncedAndroidProgressKey(key: string): boolean {
  return key === ANDROID_IDENTITY_KEY || SYNC_KEY.test(key);
}

function isBackupProgressKey(key: string): boolean {
  return key !== ANDROID_IDENTITY_KEY && isSyncedAndroidProgressKey(key);
}

export function isAndroidProgressKey(key: string): boolean {
  return isSyncedAndroidProgressKey(key) || LOCAL_KEY.test(key) || BONUS_UNLOCK_KEY.test(key) || EXTRA_LOCAL_KEYS.has(key);
}

function hasPlayerData(key: string, value: string | null): boolean {
  if (value === null) return false;
  if (BONUS_UNLOCK_KEY.test(key)) return value === ANDROID_BONUS_UNLOCKED_VALUE;
  try {
    const row = JSON.parse(value) as Record<string, unknown>;
    if (/:(?:progress):/.test(key)) {
      const stars = row.stars;
      return !!stars && typeof stars === "object" &&
        Object.values(stars).some((score) => typeof score === "number" && score > 0);
    }
    if (key.endsWith(":daily-progress") || key === "chesscito:play:tactics:v1") {
      return typeof row.totalCompleted === "number" && row.totalCompleted > 0;
    }
    if (key.endsWith(":milestones")) {
      const events = row.events;
      return row.restoredFirstGreatSession === true ||
        (!!events && typeof events === "object" && Object.keys(events).length > 0);
    }
    if (key.includes(":labyrinth-best:") || key === "chesscito:mini-arena-best") {
      return Object.values(row).some((score) => typeof score === "number" && score > 0);
    }
    return false;
  } catch {
    return isBackupProgressKey(key);
  }
}

export type AndroidProgressChange = {
  key: string;
  value: string | null;
  revision: number;
};

function backupValue(key: string, value: string | null): string {
  return JSON.stringify(projectAndroidBackup([{ key, value, revision: 0 }]));
}

type StoredProgress = AndroidProgressChange & { pending: 0 | 1 };

export interface AndroidProgressStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): Promise<boolean | void>;
  removeItem(key: string): Promise<boolean | void>;
  readAll(): Promise<AndroidProgressChange[]>;
  flush(upload: (changes: AndroidProgressChange[]) => Promise<void>): Promise<void>;
  canRestore(): boolean;
  restoreCloudProgress(changes: AndroidProgressChange[], sessionKey: string, session: string, owner?: string): Promise<boolean>;
  authStorage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
  };
  close(): void;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error("Progress transaction aborted"));
  });
}

async function transaction<T>(
  db: IDBDatabase,
  table: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const tx = db.transaction(table, mode, mode === "readwrite" ? { durability: "strict" } : undefined);
  const completed = transactionComplete(tx);
  const [value] = await Promise.all([operation(tx.objectStore(table)), completed]);
  return value;
}

function openDatabase(name: string): Promise<IDBDatabase> {
  const request = indexedDB.open(name, 2);
  request.onupgradeneeded = (event) => {
    if (event.oldVersion === 0) {
      const store = request.result.createObjectStore(PROGRESS, { keyPath: "key" });
      store.createIndex("pending", "pending");
      request.result.createObjectStore(AUTH);
      return;
    }
    const cursor = request.transaction!.objectStore(PROGRESS).openCursor();
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      const current: StoredProgress = row.value;
      // Rebuild the new backup from local records, including previously acknowledged values.
      row.update({ ...current, pending: current.value !== null && isBackupProgressKey(current.key) ? 1 : 0 });
      row.continue();
    };
  };
  return requestResult(request);
}

export async function openAndroidProgress(
  name = DB_NAME,
  merge?: (key: string, existing: string | null, incoming: string | null) => string | null,
) {
  const db = await openDatabase(name);
  db.onversionchange = () => db.close();
  let rows: StoredProgress[];
  try {
    rows = await transaction(db, PROGRESS, "readonly", (store) => requestResult(store.getAll()));
  } catch (error) {
    db.close();
    throw error;
  }

  // Best effort on WebViews that support requesting persistent origin storage.
  void navigator.storage?.persist?.().catch(() => {});
  const values = new Map(rows.map(({ key, value }) => [key, value]));
  let activeFlush: Promise<void> | undefined;

  async function commit(key: string, value: string | null, fromBackup = false) {
    if (!isAndroidProgressKey(key)) throw new Error("Unsupported Android progress key");

    const result = await transaction(db, PROGRESS, "readwrite", async (store) => {
      const existing: StoredProgress | undefined = await requestResult(store.get(key));
      const previous = existing?.value ?? null;
      value = merge ? merge(key, previous, value) : value;
      if (previous === value) return { changed: false, value: previous };

      const remoteChanged = !fromBackup && (key === ANDROID_IDENTITY_KEY || (isBackupProgressKey(key) &&
        backupValue(key, previous) !== backupValue(key, value)));
      const change: StoredProgress = {
        key,
        value,
        revision: (existing?.revision ?? 0) + (remoteChanged ? 1 : 0),
        pending: remoteChanged ? 1 : existing?.pending ?? 0,
      };
      await requestResult(store.put(change));
      return { changed: remoteChanged, value };
    });
    values.set(key, result.value);
    return result.changed;
  }

  async function drain(upload: (changes: AndroidProgressChange[]) => Promise<void>) {
    // Bound the work of a single trigger while progress can still change.
    for (let batch = 0; batch < 4; batch += 1) {
      const pending: StoredProgress[] = await transaction(
        db, PROGRESS, "readonly", (store) => requestResult(store.index("pending").getAll(1, BATCH_SIZE)),
      );
      if (!pending.length) return;

      await upload(pending.map(({ key, value, revision }) => ({ key, value, revision })));
      await transaction(db, PROGRESS, "readwrite", async (store) => {
        for (const { key, revision } of pending) {
          const current: StoredProgress | undefined = await requestResult(store.get(key));
          if (current?.revision !== revision) continue;
          await requestResult(store.put({ ...current, pending: 0 }));
        }
      });
    }
  }

  function canRestore() {
    return !Array.from(values).some(([key, value]) => hasPlayerData(key, value));
  }

  async function restoreCloudProgress(
    changes: AndroidProgressChange[],
    sessionKey: string,
    session: string,
    owner?: string,
  ) {
    if (!canRestore() || !changes.some(({ key, value }) => key === ANDROID_IDENTITY_KEY && value !== null)) return false;
    const keys = new Set<string>();
    for (const { key, value, revision } of changes) {
      if (!isSyncedAndroidProgressKey(key) || keys.has(key) ||
        !Number.isSafeInteger(revision) || revision < 1 ||
        (value !== null && (typeof value !== "string" || value.length > 65_536))) return false;
      keys.add(key);
    }

    // Commit the backup and its owner session together. No device progress is
    // overwritten if a completion landed while the remote snapshot was read.
    const initialProfile = values.get(ANDROID_IDENTITY_KEY) ?? null;
    const tx = db.transaction([PROGRESS, AUTH], "readwrite", { durability: "strict" });
    const complete = transactionComplete(tx);
    const progress = tx.objectStore(PROGRESS);
    const [restored] = await Promise.all([(async () => {
      const current: StoredProgress[] = await requestResult(progress.getAll());
      if (current.some(({ key, value }) => hasPlayerData(key, value)) ||
        (current.find(({ key }) => key === ANDROID_IDENTITY_KEY)?.value ?? null) !== initialProfile) return false;
      // A deleted local key may still have pending data from the former guest.
      // Empty-profile recovery discards those tombstones rather than uploading
      // them into the recovered Google account.
      for (const { key } of current) {
        if (isSyncedAndroidProgressKey(key)) await requestResult(progress.delete(key));
      }
      for (const change of changes) {
        await requestResult(progress.put({ ...change, pending: 0 } satisfies StoredProgress));
      }
      const auth = tx.objectStore(AUTH);
      await requestResult(auth.put(session, sessionKey));
      if (owner) await requestResult(auth.put(owner, sessionKey + ":owner"));
      return true;
    })(), complete]);

    if (restored) {
      for (const key of values.keys()) {
        if (isSyncedAndroidProgressKey(key)) values.delete(key);
      }
      for (const { key, value } of changes) values.set(key, value);
    }
    return restored;
  }

  return {
    canRestore,
    restoreCloudProgress,
    applyBackupItem: (key: string, value: string) => commit(key, value, true),
    async readAll() {
      const rows = await transaction(db, PROGRESS, "readonly", (store) => requestResult<StoredProgress[]>(store.getAll()));
      return rows.filter((row): row is StoredProgress & { value: string } => row.value !== null);
    },
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => commit(key, value),
    removeItem: (key) => commit(key, null),
    flush(upload) {
      activeFlush ??= drain(upload).finally(() => { activeFlush = undefined; });
      return activeFlush;
    },
    authStorage: {
      async getItem(key) {
        const value = await transaction(db, AUTH, "readonly", (store) => requestResult(store.get(key)));
        return typeof value === "string" ? value : null;
      },
      async setItem(key, value) {
        await transaction(db, AUTH, "readwrite", (store) => requestResult(store.put(value, key)));
      },
      async removeItem(key) {
        await transaction(db, AUTH, "readwrite", (store) => requestResult(store.delete(key)));
      },
    },
    close: () => db.close(),
  } satisfies AndroidProgressStore & { applyBackupItem(key: string, value: string): Promise<boolean> };
}

/** Bridge for shared components that read a storage update synchronously.
 * Keep the latest uncommitted value visible until the transaction succeeds. */
export function createAndroidProgressAdapter(
  store: AndroidProgressStore,
  callbacks: { onSaved?: (shouldSync: boolean) => void; onError?: (error: unknown) => void } = {},
) {
  const pending = new Map<string, { value: string | null }>();
  let active: Promise<void> | undefined;

  function retry() {
    active ??= drain().finally(() => { active = undefined; });
    return active;
  }

  async function drain() {
    try {
      for (const [key, change] of pending) {
        const shouldSync = change.value === null
          ? await store.removeItem(key)
          : await store.setItem(key, change.value);
        if (pending.get(key) === change) pending.delete(key);
        callbacks.onSaved?.(shouldSync === true);
      }
    } catch (error) {
      callbacks.onError?.(error);
    }
  }

  function enqueue(key: string, value: string | null) {
    if (!isAndroidProgressKey(key)) throw new Error("Unsupported Android progress key");
    // Reinsertion keeps a new revision visible to the active iterator if the
    // same key changes while its previous transaction is in flight.
    pending.delete(key);
    pending.set(key, { value });
    void retry();
  }

  return {
    getItem(key: string) {
      const change = pending.get(key);
      return change ? change.value : store.getItem(key);
    },
    setItem: (key: string, value: string) => enqueue(key, value),
    removeItem: (key: string) => enqueue(key, null),
    retry,
    async flushForAccountChange() {
      await retry();
      if (pending.size) throw new Error("Local progress could not be saved");
    },
  };
}
