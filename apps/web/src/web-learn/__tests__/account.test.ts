import { afterEach, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { ANDROID_IDENTITY_KEY, androidBonusUnlockKey, openAndroidProgress } from "@/android/progress-store";
import { openWebLearnAccount } from "../account";

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }));
vi.mock("@/android/progress-store", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/android/progress-store")>(),
  openAndroidProgress: vi.fn(),
}));

function localStore(records: Record<string, string> = {}, auth: Record<string, string> = {}) {
  const values = new Map(Object.entries(records));
  const session = new Map(Object.entries(auth));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    async setItem(key: string, value: string) { values.set(key, value); },
    async readAll() { return Array.from(values, ([key, value]) => ({ key, value, revision: 1 })); },
    authStorage: {
      async getItem(key: string) { return session.get(key) ?? null; },
      async removeItem(key: string) { session.delete(key); },
    },
  };
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("keeps the guest's BONUS and player ID when Google linking creates a Learn backup", async () => {
  const ownerId = "12345678-1234-4123-9123-123456789123";
  const playerId = "22222222-2222-4222-8222-222222222222";
  const identity = JSON.stringify({ id: playerId, nickname: null });
  const bonus = androidBonusUnlockKey(playerId, "rook-bonus")!;
  const guest = localStore({ [ANDROID_IDENTITY_KEY]: identity, [bonus]: "1" }, {
    "web-learn:owner": ownerId,
    "web-learn:attach": ownerId,
  });
  const account = localStore();
  vi.mocked(openAndroidProgress)
    .mockResolvedValueOnce(guest as unknown as Awaited<ReturnType<typeof openAndroidProgress>>)
    .mockResolvedValueOnce(account as unknown as Awaited<ReturnType<typeof openAndroidProgress>>);
  vi.mocked(createClient).mockReturnValue({
    auth: {
      async getSession() {
        return { data: { session: { user: { id: ownerId, is_anonymous: false, identities: [{ provider: "google" }] } } } };
      },
    },
  } as unknown as ReturnType<typeof createClient>);
  vi.stubEnv("CHESSCITO_WEB_SUPABASE_URL", "https://learn.example.test");
  vi.stubEnv("CHESSCITO_WEB_SUPABASE_PUBLISHABLE_KEY", "fixture");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(null)));
  vi.stubGlobal("BroadcastChannel", undefined);
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);

  const linked = await openWebLearnAccount();

  expect(await linked.google?.getState()).toBe("linked");
  expect(linked.store.getItem(ANDROID_IDENTITY_KEY)).toBe(identity);
  expect(linked.store.getItem(bonus)).toBe("1");
  expect(guest.getItem(bonus)).toBe("1");
  expect(await guest.authStorage.getItem("web-learn:attach")).toBeNull();
});
