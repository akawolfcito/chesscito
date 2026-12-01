import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { ANDROID_IDENTITY_KEY, type AndroidProgressChange, type AndroidProgressStore } from "./progress-store";
import { EXERCISES } from "@/lib/game/exercises";
import { startAndroidProgressSync } from "./progress-sync";

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }));

const config = {
  url: "https://learnandroidfixture.supabase.co",
  publishableKey: "sb_publishable_fixture",
};

const exerciseId = EXERCISES.rook[0].id;
const progressChange: AndroidProgressChange = {
  key: "chesscito:progress:rook",
  value: JSON.stringify({ stars: { [exerciseId]: 2 }, bestMoves: { [exerciseId]: 4 } }),
  revision: 2,
};

function fixture(changes: AndroidProgressChange[] = []) {
  const client = {
    auth: {
      signOut: vi.fn().mockResolvedValue({ error: null }),
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      signInAnonymously: vi.fn().mockResolvedValue({ data: { user: { id: "anonymous-owner" } }, error: null }),
    },
    rpc: vi.fn().mockResolvedValue({ error: null }),
  };
  client.auth.signInAnonymously.mockImplementation(async () => {
    client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: "anonymous-owner" } } }, error: null });
    return { data: { user: { id: "anonymous-owner" } }, error: null };
  });
  vi.mocked(createClient).mockReturnValue(client as unknown as ReturnType<typeof createClient>);
  const auth = new Map<string, string>();
  const store: AndroidProgressStore = {
    getItem: () => null,
    setItem: async () => {},
    removeItem: async () => {},
    flush: vi.fn(async (upload) => { if (changes.length) await upload(changes); }),
    authStorage: {
      getItem: async (key) => auth.get(key) ?? null,
      setItem: async (key, value) => { auth.set(key, value); },
      removeItem: async (key) => { auth.delete(key); },
    },
    canRestore: () => true,
    restoreCloudProgress: async () => false,
    close() {},
  };
  return { store, client };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("document", Object.assign(new EventTarget(), { visibilityState: "visible" }));
  vi.stubGlobal("navigator", { onLine: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Android progress sync", () => {
  it("does not authenticate or upload an empty outbox", async () => {
    const { store, client } = fixture();
    const sync = startAndroidProgressSync(store, config);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(store.flush).toHaveBeenCalledOnce();
    expect(client.auth.getSession).not.toHaveBeenCalled();
    expect(client.rpc).not.toHaveBeenCalled();
    sync.stop();
  });

  it("debounces and batches changes after the device comes online", async () => {
    const { store, client } = fixture([progressChange]);
    vi.stubGlobal("navigator", { onLine: false });
    const sync = startAndroidProgressSync(store, config);
    sync.notify();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(store.flush).not.toHaveBeenCalled();

    vi.stubGlobal("navigator", { onLine: true });
    window.dispatchEvent(new Event("online"));
    sync.notify();
    await vi.advanceTimersByTimeAsync(1_500);

    expect(client.auth.signInAnonymously).toHaveBeenCalledOnce();
    expect(client.rpc).toHaveBeenCalledExactlyOnceWith("sync_android_backup", {
      p_player: expect.any(String),
      p_nickname: null,
      p_nickname_changed: false,
      p_exercises: [{ piece: "rook", exercise_id: exerciseId, stars: 2 }],
      p_focus_days: [],
      p_legacy_focus: null,
      p_first_great_session: false,
    });
    sync.stop();
  });

  it("does not create an account for a nickname-only change", async () => {
    const { store, client } = fixture([{ key: ANDROID_IDENTITY_KEY, revision: 1, value: "{}" }]);
    const sync = startAndroidProgressSync(store, config);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(client.auth.signInAnonymously).not.toHaveBeenCalled();
    expect(client.rpc).not.toHaveBeenCalled();
    sync.stop();
  });

  it("does not send owned progress with an absent or different session", async () => {
    const { store, client } = fixture([progressChange]);
    vi.spyOn(store.authStorage, "getItem").mockImplementation(async (key) => key.endsWith(":owner") ? "original-owner" : null);
    const sync = startAndroidProgressSync(store, config);
    await vi.advanceTimersByTimeAsync(1_500);
    client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: "other-owner" } } }, error: null });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(client.auth.signInAnonymously).not.toHaveBeenCalled();
    expect(client.rpc).not.toHaveBeenCalled();
    sync.stop();
  });

  it("suspends backup on a failed deletion and retries only with the original owner", async () => {
    const { store, client } = fixture([progressChange]);
    const sync = startAndroidProgressSync(store, config);
    await vi.advanceTimersByTimeAsync(1_500);
    expect(await sync.account.getState()).toBe("active");
    const count = client.rpc.mock.calls.length;
    client.rpc.mockResolvedValueOnce({ error: new Error("Interrupted response") });
    await expect(sync.account.deleteAccount()).rejects.toThrow("Interrupted response");
    expect(await sync.account.getState()).toBe("pending");
    sync.notify();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(client.rpc).toHaveBeenCalledTimes(count + 1);
    await sync.account.deleteAccount();
    expect(await sync.account.getState()).toBe("deleted");
    expect(client.rpc).toHaveBeenLastCalledWith("delete_android_account");
    sync.stop();

    const restarted = startAndroidProgressSync(store, config);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(client.auth.signInAnonymously).toHaveBeenCalledOnce();
    expect(client.rpc).toHaveBeenCalledTimes(count + 2);
    restarted.stop();
  });

  it("stops after bounded retries until a new event", async () => {
    const { store, client } = fixture([progressChange]);
    client.rpc.mockResolvedValue({ error: new Error("fixture failure") });
    const sync = startAndroidProgressSync(store, config);
    await vi.advanceTimersByTimeAsync(180_000);
    expect(client.rpc).toHaveBeenCalledTimes(4);

    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(1_500);
    expect(client.rpc).toHaveBeenCalledTimes(5);
    sync.stop();
  });
});
