import { describe, expect, it, vi } from "vitest";
import {
  createAndroidProgressAdapter,
  isAndroidProgressKey,
  isSyncedAndroidProgressKey,
  type AndroidProgressStore,
} from "./progress-store";

const TEST_KEY = "chesscito:progress:rook";
const FIRST = '{"stars":{"intro":1}}';
const SECOND = '{"stars":{"intro":2}}';

function memoryStore(): AndroidProgressStore {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async (key) => { values.delete(key); },
    readAll: async () => [],
    flush: async () => {},
    authStorage: {
      getItem: async () => null,
      setItem: async () => {},
      removeItem: async () => {},
    },
    canRestore: () => true,
    restoreCloudProgress: async () => false,
    close() {},
  };
}

describe("Android progress adapter", () => {
  it("accepts Learn progress for sync and keeps session values local", () => {
    expect(isSyncedAndroidProgressKey("chesscito:lite:rc-1:progress:rook")).toBe(true);
    expect(isAndroidProgressKey("chesscito:play:tactics:v1")).toBe(true);
    expect(isSyncedAndroidProgressKey("chesscito:play:tactics:v1")).toBe(false);
    expect(isAndroidProgressKey("chesscito:mini-arena-best")).toBe(true);
    expect(isSyncedAndroidProgressKey("chesscito:mini-arena-best")).toBe(false);
    expect(isAndroidProgressKey("chesscito:streak")).toBe(true);
    expect(isSyncedAndroidProgressKey("chesscito:streak")).toBe(false);
    expect(isAndroidProgressKey("chesscito:daily-session")).toBe(true);
    expect(isSyncedAndroidProgressKey("chesscito:daily-session")).toBe(false);
    expect(isAndroidProgressKey("chesscito:attempt-outbox:v1:wallet")).toBe(false);
  });

  it("keeps the latest value visible while a previous revision commits", async () => {
    const store = memoryStore();
    const save = store.setItem;
    let unblock = () => {};
    const pending = new Promise<void>((resolve) => { unblock = resolve; });
    vi.spyOn(store, "setItem").mockImplementationOnce(async (key, value) => {
      await pending;
      await save(key, value);
    });
    const adapter = createAndroidProgressAdapter(store);

    adapter.setItem(TEST_KEY, FIRST);
    adapter.setItem(TEST_KEY, SECOND);

    expect(adapter.getItem(TEST_KEY)).toBe(SECOND);
    expect(store.getItem(TEST_KEY)).toBeNull();
    unblock();

    await vi.waitFor(() => expect(store.getItem(TEST_KEY)).toBe(SECOND));
  });

  it("reports a failed transaction and retains the change for resume", async () => {
    const store = memoryStore();
    const onError = vi.fn();
    vi.spyOn(store, "setItem").mockRejectedValueOnce(new Error("storage failure"));
    const adapter = createAndroidProgressAdapter(store, { onError });

    adapter.setItem(TEST_KEY, FIRST);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(adapter.getItem(TEST_KEY)).toBe(FIRST);
    expect(store.getItem(TEST_KEY)).toBeNull();

    await adapter.retry();
    expect(store.getItem(TEST_KEY)).toBe(FIRST);
    adapter.removeItem(TEST_KEY);
    expect(adapter.getItem(TEST_KEY)).toBeNull();
    await vi.waitFor(() => expect(store.getItem(TEST_KEY)).toBeNull());
  });
});
