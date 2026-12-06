import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { ANDROID_IDENTITY_KEY, type AndroidProgressChange, type AndroidProgressStore } from "./progress-store";
import { EXERCISES } from "@/lib/game/exercises";
import * as identity from "./identity";
import { startAndroidProgressSync } from "./progress-sync";

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }));

const config = {
  url: "https://learnandroidfixture.supabase.co",
  publishableKey: "sb_publishable_fixture",
};
const sessionKey = "sb-learnandroidfixture-auth-token";
const ownerKey = `${sessionKey}:owner`;
const deletionKey = `${sessionKey}:deletion`;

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
      signInAnonymously: vi.fn(),
      linkIdentity: vi.fn(),
      signInWithOAuth: vi.fn(),
      exchangeCodeForSession: vi.fn(),
    },
    rpc: vi.fn().mockResolvedValue({ error: null }),
  };
  client.auth.signInAnonymously.mockImplementation(async () => {
    const user = { id: "anonymous-owner", is_anonymous: true };
    client.auth.getSession.mockResolvedValue({ data: { session: { user } }, error: null });
    return { data: { user }, error: null };
  });
  vi.mocked(createClient).mockReturnValue(client as unknown as ReturnType<typeof createClient>);
  const auth = new Map<string, string>();
  const store: AndroidProgressStore = {
    getItem: () => null,
    setItem: async () => {},
    removeItem: async () => {},
    readAll: vi.fn(async () => changes),
    flush: vi.fn(async (upload) => { if (changes.length) await upload(changes); }),
    authStorage: {
      getItem: async (key) => auth.get(key) ?? null,
      setItem: async (key, value) => { auth.set(key, value); },
      removeItem: async (key) => { auth.delete(key); },
    },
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
  vi.restoreAllMocks();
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
    expect(await sync.account.getState()).toBe("hidden");
    expect(client.rpc).toHaveBeenLastCalledWith("delete_android_account");
    sync.stop();

    const restarted = startAndroidProgressSync(store, config);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(client.auth.signInAnonymously).toHaveBeenCalledOnce();
    expect(client.rpc).toHaveBeenCalledTimes(count + 2);
    restarted.stop();
  });

  it("migrates a completed deletion and backs up retained progress only after an explicit Google link", async () => {
    const { store, client } = fixture();
    vi.spyOn(identity, "getAndroidIdentity").mockReturnValue({
      id: "00000000-0000-4000-8000-000000000001", nickname: "QA Player",
    });
    const staleKeys = [sessionKey, `${sessionKey}-code-verifier`, `${sessionKey}:google-link`, ownerKey];
    for (const key of staleKeys) await store.authStorage.setItem(key, "stale");
    await store.authStorage.setItem(deletionKey, "deleted");
    vi.mocked(store.readAll).mockResolvedValue([progressChange]);

    let callback: ((url: string) => void) | undefined;
    const bridge = {
      open: vi.fn(async (_url: string) => {}),
      getLaunchUrl: async () => null,
      addListener: async (handler: (url: string) => void) => {
        callback = handler;
        return { remove: async () => {} };
      },
    };
    const initial = startAndroidProgressSync(store, { ...config, googleBridge: bridge, enableGoogleRestore: true });
    expect(await initial.account.getState()).toBe("hidden");
    for (const key of staleKeys) expect(await store.authStorage.getItem(key)).toBeNull();
    expect(await store.authStorage.getItem(deletionKey)).toBe("guest");
    initial.notify();
    await vi.advanceTimersByTimeAsync(60_000);
    initial.stop();

    const reopened = startAndroidProgressSync(store, { ...config, googleBridge: bridge, enableGoogleRestore: true });
    window.dispatchEvent(new Event("online"));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await reopened.identity?.getState()).toBe("guest");
    expect(reopened.identity?.canRestore()).toBe(true);
    expect(client.auth.signInAnonymously).not.toHaveBeenCalled();
    expect(client.rpc).not.toHaveBeenCalled();

    client.auth.linkIdentity.mockResolvedValue({ data: { url: "https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=" + config.url + "/auth/v1/callback" }, error: null });
    await reopened.identity?.linkGoogle();
    expect(client.auth.signInAnonymously).toHaveBeenCalledOnce();
    expect(bridge.open).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(client.rpc).not.toHaveBeenCalled();

    const user = { id: "anonymous-owner", is_anonymous: false, identities: [{ provider: "google" }] };
    const session = { user };
    const authStorage = vi.mocked(createClient).mock.lastCall?.[2]?.auth?.storage;
    client.auth.exchangeCodeForSession.mockImplementation(async () => {
      await authStorage?.setItem(sessionKey, JSON.stringify(session));
      client.auth.getSession.mockResolvedValue({ data: { session }, error: null });
      return { data: { user, session }, error: null };
    });
    const redirect = client.auth.linkIdentity.mock.lastCall?.[0].options.redirectTo;
    callback?.(redirect + "&code=fixture-code-for-google-qa");
    client.rpc.mockResolvedValueOnce({ error: new Error("Backup temporarily unavailable") });
    await vi.advanceTimersByTimeAsync(1_500);
    expect(await store.authStorage.getItem(deletionKey)).toBe("guest");
    await vi.advanceTimersByTimeAsync(2_000);
    expect(client.rpc).toHaveBeenLastCalledWith("sync_android_backup", expect.objectContaining({
      p_nickname: "QA Player",
      p_nickname_changed: true,
      p_exercises: [{ piece: "rook", exercise_id: exerciseId, stars: 2 }],
    }));
    expect(await store.authStorage.getItem(deletionKey)).toBeNull();
    expect(await reopened.account.getState()).toBe("active");
    expect(client.auth.signInAnonymously).toHaveBeenCalledOnce();
    reopened.stop();
  });

  it("recovers the existing Google profile without uploading the guest outbox", async () => {
    const { store, client } = fixture([progressChange]);
    await store.authStorage.setItem(deletionKey, "guest");
    let receive: ((value: string) => void) | undefined;
    const open = vi.fn(async (_url: string) => {});
    const sync = startAndroidProgressSync(store, {
      ...config,
      enableGoogleRestore: true,
      googleBridge: {
        open,
        getLaunchUrl: async () => null,
        addListener: async (handler) => {
          receive = handler;
          return { remove: async () => {} };
        },
      },
    });
    const flush = vi.fn(async () => {});
    sync.setBeforeRestore(flush);
    const player = "00000000-0000-4000-8000-000000000002";
    const user = { id: "remote-owner", is_anonymous: false, identities: [{ provider: "google" }] };
    const session = { user, access_token: "fixture" };
    const storage = vi.mocked(createClient).mock.lastCall?.[2]?.auth?.storage;
    client.auth.signInWithOAuth.mockImplementation(async ({ options: { redirectTo } }) => {
      const target = new URL(config.url + "/auth/v1/authorize");
      target.search = new URLSearchParams({
        redirect_to: redirectTo, provider: "google", code_challenge: "a".repeat(43), code_challenge_method: "s256",
      }).toString();
      return { data: { url: target.href }, error: null };
    });
    client.auth.exchangeCodeForSession.mockImplementation(async () => {
      await storage?.setItem(sessionKey, JSON.stringify(session));
      return { data: { session, user }, error: null };
    });
    const fetchBackup = vi.fn(async () => new Response(JSON.stringify({
      player_id: player, nickname: "Cloud Player", exercises: [], focus_days: [], legacy_focus: null, first_great_session: false,
    })));
    vi.stubGlobal("fetch", fetchBackup);
    const restore = vi.spyOn(store, "restoreCloudProgress").mockResolvedValue(true);

    await sync.identity?.restoreWithGoogle();
    const [target] = open.mock.calls[0];
    receive?.(new URL(target).searchParams.get("redirect_to") + "&code=fixture-code-for-google-qa");
    await vi.advanceTimersByTimeAsync(60_000);

    expect(fetchBackup).toHaveBeenCalledExactlyOnceWith(new URL(config.url + "/rest/v1/rpc/read_android_backup"), expect.any(Object));
    expect(flush).toHaveBeenCalledOnce();
    expect(restore).toHaveBeenCalledExactlyOnceWith([
      { key: ANDROID_IDENTITY_KEY, value: JSON.stringify({ id: player, nickname: "Cloud Player" }), revision: 1 },
    ], sessionKey, JSON.stringify(session), user.id);
    expect(sync.identity?.wasRestored()).toBe(true);
    expect(client.auth.signInAnonymously).not.toHaveBeenCalled();
    expect(client.rpc).not.toHaveBeenCalled();
    sync.stop();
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
