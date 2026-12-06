import { createClient } from "@supabase/supabase-js";
import { ANDROID_IDENTITY_KEY, type AndroidProgressStore } from "./progress-store";
import { getAndroidIdentity } from "./identity";
import { decodeAndroidBackup, projectAndroidBackup, learnBackupWriteArgs } from "./backup-data";
import { createOAuthSessionStorage, isGoogleUser, startGoogleIdentity, type GoogleOAuthBridge } from "./google-identity";

type ProgressSyncConfig = {
  url: string;
  publishableKey: string;
  googleBridge?: GoogleOAuthBridge;
  enableGoogleRestore?: boolean;
};

export function requestWithTimeout(input: RequestInfo | URL, init?: RequestInit) {
  const controller = new AbortController();
  const existing = init?.signal;
  const abort = () => controller.abort(existing?.reason);
  if (existing?.aborted) abort();
  else existing?.addEventListener("abort", abort, { once: true });
  const timeout = setTimeout(() => controller.abort(), 15_000);
  return fetch(input, { ...init, redirect: "error", signal: controller.signal }).finally(() => {
    clearTimeout(timeout);
    existing?.removeEventListener("abort", abort);
  });
}

const RETRY_DELAYS = [2_000, 10_000, 30_000];
const COLLECT_DELAY_MS = 1_500;
const PROFILE_AWAITS_SESSION = new Error("Profile is saved locally until there is a backup session");

export function startAndroidProgressSync(
  store: AndroidProgressStore,
  { url, publishableKey, googleBridge, enableGoogleRestore }: ProgressSyncConfig,
) {
  const endpoint = new URL(url);
  if (
    endpoint.protocol !== "https:" ||
    !/^[a-z0-9]+\.supabase\.co$/.test(endpoint.hostname) ||
    endpoint.username ||
    endpoint.password ||
    !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(publishableKey)
  ) {
    throw new Error("Android progress sync requires a valid public Supabase configuration");
  }

  // Match the storage key used by previous Android builds for this project.
  const storageKey = `sb-${endpoint.hostname.split(".")[0]}-auth-token`;
  const ownerKey = storageKey + ":owner";
  const deletionKey = storageKey + ":deletion";
  let deletion: "pending" | "deleted" | "guest" | null = "pending";
  async function returnToGuest() {
    await Promise.all([storageKey, storageKey + "-code-verifier", storageKey + ":google-link", ownerKey]
      .map((key) => store.authStorage.removeItem(key)));
    await store.authStorage.setItem(deletionKey, "guest");
    deletion = "guest";
  }
  // Fail closed until the marker is loaded. Learning never waits for it.
  const deletionReady = store.authStorage.getItem(deletionKey)
    .then(async (value) => {
      if (value === "deleted") await returnToGuest();
      else deletion = value === null || value === "guest" ? value : "pending";
    });
  const persistence = createOAuthSessionStorage({
    ...store.authStorage,
    async getItem(key) {
      await deletionReady;
      return store.authStorage.getItem(key);
    },
  }, storageKey);
  const client = createClient(endpoint.origin, publishableKey, {
    auth: {
      storage: persistence.storage,
      storageKey,
      flowType: "pkce",
      detectSessionInUrl: false,
      autoRefreshToken: false,
      persistSession: true,
    },
    global: { fetch: requestWithTimeout },
  });

  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let running = false;
  let deleting = false;
  let requested = false;
  let activeSend: Promise<void> | undefined;
  let flushLocal = async () => {};
  const identity = googleBridge ? startGoogleIdentity(client.auth, persistence, storageKey, googleBridge, {
    authorizationCallback: endpoint.origin + "/auth/v1/callback",
    async beforeAuth() {
      await deletionReady;
      if (deletion === "pending" || deletion === "deleted" || deleting) throw new Error("Backup deletion has been requested");
      await activeSend;
    },
    async beforeLink(owner) {
      const boundOwner = await store.authStorage.getItem(ownerKey);
      if (boundOwner && owner !== boundOwner) throw new Error("Google linking needs the original account");
      // Back up an explicit link even when a player has no exercises yet.
      await store.setItem(ANDROID_IDENTITY_KEY, JSON.stringify(getAndroidIdentity()));
    },
    onSettled: notify,
  }, enableGoogleRestore ? {
    canRestore: () => deletion !== "pending" && deletion !== "deleted",
    authorizeUrl(value, redirectTo) {
      const url = new URL(value);
      return url.origin === endpoint.origin && url.pathname === "/auth/v1/authorize" &&
        !url.username && !url.password && !url.hash &&
        url.searchParams.get("provider") === "google" &&
        url.searchParams.get("redirect_to") === redirectTo &&
        /^[a-zA-Z0-9_-]{43}$/.test(url.searchParams.get("code_challenge") ?? "") &&
        url.searchParams.get("code_challenge_method")?.toLowerCase() === "s256";
    },
    async restore(session, stagedSession) {
      const backup = new URL("/rest/v1/rpc/read_android_backup", endpoint);
      const response = await requestWithTimeout(backup, {
        method: "POST",
        headers: {
          apikey: publishableKey,
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
        body: "{}",
      });
      if (!response.ok) return false;
      const decoded = decodeAndroidBackup(await response.json());
      if (!decoded) return false;
      await flushLocal();
      return store.restoreCloudProgress([
        ...decoded.changes,
        { key: ANDROID_IDENTITY_KEY, value: JSON.stringify(decoded.identity), revision: 1 },
      ], storageKey, stagedSession, session.user.id);
    },
  } : undefined) : undefined;

  function available() {
    return !stopped && !deleting && deletion !== "pending" && deletion !== "deleted" &&
      !identity?.busy && !identity?.wasRestored() && !persistence.pending && navigator.onLine && document.visibilityState === "visible";
  }

  function schedule(delay: number, retry: number) {
    if (!available()) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      activeSend = send(retry).finally(() => { activeSend = undefined; });
    }, delay);
  }

  async function send(retry: number) {
    if (!available() || running) return;
    requested = false;
    running = true;
    try {
      if (deletion === "guest") {
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        const user = data.session?.user;
        // Only a completed, explicit Google flow can resume sync after deletion.
        if (!user || !isGoogleUser(user)) return;
        const owner = await store.authStorage.getItem(ownerKey);
        if (owner && owner !== user.id) throw new Error("Backup needs its original account");
        // The deleted backup may have included rows no longer in the outbox.
        const changes = await store.readAll();
        if (!available()) throw new Error("Android progress sync is paused");
        const { error: backupError } = await client.rpc(
          "sync_android_backup", learnBackupWriteArgs(getAndroidIdentity(), changes, true),
        );
        if (backupError) throw backupError;
        await store.authStorage.setItem(ownerKey, user.id);
        await store.authStorage.removeItem(deletionKey);
        deletion = null;
      }
      await store.flush(async (changes) => {
        if (!available()) throw new Error("Android progress sync is paused");
        const projected = projectAndroidBackup(changes);
        const changedProfile = changes.find(({ key }) => key === ANDROID_IDENTITY_KEY);
        const hasProgress = projected.exercises.length > 0 || projected.focus_days.length > 0 ||
          projected.legacy_focus !== null || projected.first_great_session;
        if (!hasProgress && !changedProfile) return;

        const { data, error: sessionError } = await client.auth.getSession();
        if (sessionError) throw sessionError;
        const previousOwner = await store.authStorage.getItem(ownerKey);
        let owner = data.session?.user.id;
        if (previousOwner && owner !== previousOwner) throw new Error("Backup needs its original account");
        if (!owner && !hasProgress) throw PROFILE_AWAITS_SESSION;
        if (!owner) {
          const { data: anonymous, error } = await client.auth.signInAnonymously();
          if (error) throw error;
          owner = anonymous.user?.id;
          if (!owner) throw new Error("Backup could not establish an account");
        }
        if (!previousOwner) await store.authStorage.setItem(ownerKey, owner);

        if (!available()) throw new Error("Android progress sync is paused");
        const player = getAndroidIdentity();
        const { error } = await client.rpc(
          "sync_android_backup", learnBackupWriteArgs(player, changes, Boolean(changedProfile)),
        );
        if (error) throw error;
      });
      if (requested) schedule(COLLECT_DELAY_MS, 0);
    } catch (error) {
      if (error !== PROFILE_AWAITS_SESSION && retry < RETRY_DELAYS.length) schedule(RETRY_DELAYS[retry], retry + 1);
    } finally {
      running = false;
    }
  }

  function notify() {
    requested = true;
    if (!running) schedule(COLLECT_DELAY_MS, 0);
  }

  window.addEventListener("online", notify);
  document.addEventListener("visibilitychange", notify);
  void deletionReady.then(notify).catch(() => {});

  const account = {
    async getState(): Promise<"hidden" | "active" | "pending" | "deleted"> {
      await deletionReady;
      if (deletion === "pending" || deletion === "deleted") return "pending";
      if (deletion === "guest") return "hidden";
      return await store.authStorage.getItem(ownerKey) ? "active" : "hidden";
    },
    async deleteAccount() {
      if (stopped || deleting || identity?.busy) throw new Error("Another account action is running");
      deleting = true;
      try {
        await deletionReady;
        if (deletion === "deleted") {
          await returnToGuest();
          return;
        }
        await activeSend;
        const owner = await store.authStorage.getItem(ownerKey);
        const { data, error } = await client.auth.getSession();
        if (error || !owner || data.session?.user.id !== owner) {
          throw new Error("The original backup session is needed to delete its account");
        }
        // Suspend sync across restarts even if the server response is lost.
        await store.authStorage.setItem(deletionKey, "pending");
        deletion = "pending";
        const { error: deletionError } = await client.rpc("delete_android_account");
        if (deletionError) throw deletionError;
        await store.authStorage.setItem(deletionKey, "deleted");
        deletion = "deleted";
        await client.auth.signOut({ scope: "local" }).catch(() => {});
        await returnToGuest();
      } finally {
        deleting = false;
      }
    },
  };

  return {
    notify,
    identity,
    account,
    setBeforeRestore(flush: () => Promise<void>) { flushLocal = flush; },
    stop() {
      stopped = true;
      identity?.stop();
      clearTimeout(timer);
      window.removeEventListener("online", notify);
      document.removeEventListener("visibilitychange", notify);
    },
  };
}
