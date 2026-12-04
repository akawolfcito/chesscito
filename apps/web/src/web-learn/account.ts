import { createClient, type Session } from "@supabase/supabase-js";
import { decodeAndroidBackup, learnBackupWriteArgs } from "@/android/backup-data";
import { createOAuthSessionStorage, isGoogleAuthorization, isGoogleUser } from "@/android/google-identity";
import { createLocalPlayerId, getAndroidIdentity } from "@/android/identity";
import type { AndroidBackupAccount, AndroidProfileGoogle } from "@/android/player-profile";
import { ANDROID_IDENTITY_KEY, openAndroidProgress } from "@/android/progress-store";
import { requestWithTimeout } from "@/android/progress-sync";
import { WEB_LEARN_PATH } from "@/lib/runtime-platform";
import { mergeLearningRecord } from "./local-merge";

const DB = "chesscito-learn-web";
const OWNER = "web-learn:owner";
const ATTACH = "web-learn:attach";
const FLOW = "web-learn:oauth";
const AUTH = "chesscito-learn-web-auth";
const CALLBACK = WEB_LEARN_PATH + "/auth/callback";
const VERIFY = AUTH + "-code-verifier";
type Store = Awaited<ReturnType<typeof openAndroidProgress>>;
type Flow = { nonce: string; until: number; linkOwner: string | null; priorOwner: string | null; returnPath: string };
type Issue = ReturnType<AndroidProfileGoogle["getIssue"]>;

function readFlow(): Flow | undefined {
  try {
    const flow = JSON.parse(sessionStorage.getItem(FLOW) ?? "null") as Flow | null;
    if (flow && /^[a-f0-9-]{36}$/i.test(flow.nonce) && flow.until > Date.now() &&
      (flow.returnPath === WEB_LEARN_PATH || flow.returnPath.startsWith(WEB_LEARN_PATH + "/")) &&
      !flow.returnPath.includes("\\")) return flow;
  } catch { /* Start a fresh sign-in after an invalid flow. */ }
}

async function setInitialPlayer(store: Store, identity = { id: createLocalPlayerId(), nickname: null as string | null }) {
  if (!store.getItem(ANDROID_IDENTITY_KEY)) await store.setItem(ANDROID_IDENTITY_KEY, JSON.stringify(identity));
}

export async function openWebLearnAccount() {
  const guest = await openAndroidProgress(DB, mergeLearningRecord);
  await setInitialPlayer(guest);
  const url = process.env.CHESSCITO_WEB_SUPABASE_URL;
  const key = process.env.CHESSCITO_WEB_SUPABASE_PUBLISHABLE_KEY;
  const base = { store: guest, notify() {}, setBeforeAccountChange(_flush: () => Promise<void>) {} };
  if (!url || !key) return { ...base, google: undefined, account: undefined };

  const endpoint = new URL(url);
  // PKCE verifier belongs to the initiating tab; the profile session survives reloads.
  const persistence = createOAuthSessionStorage({
    getItem: (name) => name === VERIFY ? Promise.resolve(sessionStorage.getItem(name)) : guest.authStorage.getItem(name),
    setItem: async (name, value) => {
      if (name === VERIFY) sessionStorage.setItem(name, value);
      else await guest.authStorage.setItem(name, value);
    },
    removeItem: async (name) => {
      if (name === VERIFY) sessionStorage.removeItem(name);
      else await guest.authStorage.removeItem(name);
    },
  }, AUTH);
  const client = createClient(endpoint.origin, key, {
    auth: {
      storageKey: AUTH, storage: persistence.storage, flowType: "pkce",
      detectSessionInUrl: false, autoRefreshToken: false, persistSession: true,
    },
    global: { fetch: requestWithTimeout },
  });

  // Pin the same authenticated session across read/write/delete. Another tab's
  // account switch cannot redirect a pending request into the new account.
  async function rpc(session: Session, name: "read_android_backup" | "sync_android_backup" | "delete_android_account", body = {}) {
    const response = await requestWithTimeout(new URL("/rest/v1/rpc/" + name, endpoint), {
      method: "POST",
      headers: { apikey: key!, Authorization: "Bearer " + session.access_token, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error("Learn backup request failed");
    return name === "read_android_backup" ? response.json() as Promise<unknown> : null;
  }

  const changes = typeof BroadcastChannel === "function" ? new BroadcastChannel("chesscito-learn-web-account") : null;
  let issue: Issue = null;
  const session = async () => (await client.auth.getSession()).data.session;
  if (location.pathname.startsWith(CALLBACK + "/")) {
    const callback = new URL(location.href);
    const code = callback.searchParams.getAll("code");
    const flow = readFlow();
    sessionStorage.removeItem(FLOW);
    history.replaceState(history.state, "", flow?.returnPath ?? WEB_LEARN_PATH);
    if (flow?.nonce === callback.pathname.slice(CALLBACK.length + 1) && code.length === 1 &&
      /^[a-z0-9_-]{20,256}$/i.test(code[0]) && !callback.hash && !callback.searchParams.has("error")) {
      try {
        const current = await session();
        if ((current?.user.id ?? null) !== flow.priorOwner) throw new Error("Account changed");
        let owner: string | undefined;
        const approved = await persistence.exchange(async () => {
          const { data, error } = await client.auth.exchangeCodeForSession(code[0]);
          if (error || !data.session || !isGoogleUser(data.user) ||
            (flow.linkOwner && data.user.id !== flow.linkOwner)) return false;
          owner = data.user.id;
          return true;
        });
        if (!approved || !owner) throw new Error("Google session unavailable");
        if (flow.linkOwner) await guest.authStorage.setItem(ATTACH, owner);
        await guest.authStorage.setItem(OWNER, owner);
        changes?.postMessage("session-changed");
      } catch { issue = "failed"; }
    } else {
      const error = callback.searchParams.get("error_code") ?? callback.searchParams.get("error");
      issue = error === "access_denied" ? "cancelled" : error === "identity_already_exists" ? "conflict" : "failed";
    }
    sessionStorage.removeItem(VERIFY);
  }

  const current = navigator.onLine ? await session().catch(() => null) : null;
  const rememberedOwner = await guest.authStorage.getItem(OWNER);
  let owner = current && isGoogleUser(current.user) && current.user.id === rememberedOwner
    ? current.user.id : navigator.onLine ? null : rememberedOwner;
  if (owner && !/^[a-f0-9-]{36}$/i.test(owner)) owner = null;
  const accountName = owner ? DB + ":" + owner : null;
  const store = accountName ? await openAndroidProgress(accountName, mergeLearningRecord) : guest;
  const deletionKey = "web-learn:deletion";
  let ready = !owner || !!store.getItem(ANDROID_IDENTITY_KEY);
  let pendingDeletion = await store.authStorage.getItem(deletionKey) === "pending";
  const attached = owner !== null && await guest.authStorage.getItem(ATTACH) === owner;

  async function ownSession() {
    const active = await session();
    if (!owner || active?.user.id !== owner || !isGoogleUser(active.user)) throw new Error("Learn account changed");
    return active;
  }

  async function upload(active: Session) {
    const player = getAndroidIdentity();
    await store.flush(async (rows) => {
      await rpc(active, "sync_android_backup", learnBackupWriteArgs(
        player, rows, rows.some(({ key: rowKey }) => rowKey === ANDROID_IDENTITY_KEY),
      ));
    });
  }

  async function restore(active: Session) {
    const raw = await rpc(active, "read_android_backup");
    const backup = decodeAndroidBackup(raw);
    if (raw !== null && !backup) throw new Error("Invalid Learn backup");
    const saved = store.getItem(ANDROID_IDENTITY_KEY);
    if (backup && saved && JSON.parse(saved).id !== backup.identity.id) throw new Error("Learn player changed");
    if (backup) {
      if (!saved) await store.applyBackupItem(ANDROID_IDENTITY_KEY, JSON.stringify(backup.identity));
      for (const row of backup.changes) {
        if (row.value !== null) await store.applyBackupItem(row.key, row.value);
      }
    } else {
      const guestIdentity = attached ? JSON.parse(guest.getItem(ANDROID_IDENTITY_KEY)!) : undefined;
      await setInitialPlayer(store, guestIdentity);
    }
    // Keep device-only records in this browser when linking its guest profile.
    // The shared projection still excludes them from the RPC payload.
    if (attached && !backup) {
      for (const row of await guest.readAll()) {
        if (row.key !== ANDROID_IDENTITY_KEY) {
          await store.setItem(row.key, row.value);
        }
      }
      const nickname = JSON.parse(guest.getItem(ANDROID_IDENTITY_KEY) ?? "{}").nickname;
      if (nickname) {
        const player = JSON.parse(store.getItem(ANDROID_IDENTITY_KEY)!);
        await store.setItem(ANDROID_IDENTITY_KEY, JSON.stringify({ ...player, nickname }));
      }
    }
    if (attached) await guest.authStorage.removeItem(ATTACH);
    ready = true;
  }

  // Load the canonical identity before mounting a fresh or explicitly restored account.
  if (owner && current && !pendingDeletion) {
    try { await restore(current); }
    catch { issue = "backup-unavailable"; }
  }
  // A failed first download must never invent a different canonical player.
  const displayedStore = ready ? store : guest;
  let running: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let changing = false;
  let dirty = false;
  let flushLocal = async () => {};
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());

  function notify() {
    if (!owner || changing || pendingDeletion || !navigator.onLine || document.hidden) return;
    dirty = true;
    if (running) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      dirty = false;
      running = (async () => {
        const active = await ownSession();
        if (!ready) {
          await restore(active);
          await flushLocal();
          location.reload();
          return;
        }
        await upload(active);
        if (issue === "backup-unavailable") { issue = null; emit(); }
      })().catch(() => {
        issue = "backup-unavailable";
        emit();
      }).finally(() => {
        running = undefined;
        if (dirty) notify();
      });
    }, 1_500);
  }

  window.addEventListener("online", notify);
  document.addEventListener("visibilitychange", notify);
  changes?.addEventListener("message", () => {
    if (!changing) void flushLocal().then(() => location.reload()).catch(() => {});
  });
  notify();

  async function login(link: boolean) {
    if (owner || changing) return;
    changing = true;
    try {
      await flushLocal();
      let prior = await session();
      if (link && !prior) {
        const { data, error } = await client.auth.signInAnonymously();
        if (error || !data.session) throw new Error("Guest backup unavailable");
        prior = data.session;
      }
      if (prior && !prior.user.is_anonymous) throw new Error("Account already signed in");
      const nonce = createLocalPlayerId();
      const redirectTo = new URL(CALLBACK + "/" + nonce, location.origin).href;
      const credentials = { provider: "google" as const, options: { skipBrowserRedirect: true, redirectTo, scopes: "openid" } };
      const { data, error } = link
        ? await client.auth.linkIdentity(credentials)
        : await client.auth.signInWithOAuth(credentials);
      const target = data.url ? new URL(data.url) : null;
      const valid = target && (link ? isGoogleAuthorization(target.href, endpoint.origin + "/auth/v1/callback")
        : target.origin === endpoint.origin && target.pathname === "/auth/v1/authorize" &&
          target.searchParams.get("provider") === "google" && target.searchParams.get("redirect_to") === redirectTo &&
          /^[a-zA-Z0-9_-]{43}$/.test(target.searchParams.get("code_challenge") ?? "") &&
          target.searchParams.get("code_challenge_method")?.toLowerCase() === "s256");
      if (error || !target || !valid) throw new Error("Invalid Google OAuth redirect");
      sessionStorage.setItem(FLOW, JSON.stringify({
        nonce, until: Date.now() + 600_000, priorOwner: prior?.user.id ?? null,
        linkOwner: link ? prior?.user.id ?? null : null,
        returnPath: location.pathname + location.search,
      } satisfies Flow));
      location.assign(target.href);
    } catch {
      changing = false;
      issue = "failed";
      emit();
      throw new Error("Google sign-in could not start");
    }
  }

  async function clearAccount() {
    await guest.authStorage.removeItem(OWNER);
    await guest.authStorage.removeItem(AUTH);
    await guest.authStorage.removeItem(ATTACH);
    changes?.postMessage("session-changed");
    location.reload();
  }

  const google: AndroidProfileGoogle = {
    async getState() { return owner ? "linked" : "guest"; },
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    canRestore: () => !owner,
    wasRestored: () => false,
    getIssue: () => issue,
    linkGoogle: () => login(true),
    restoreWithGoogle: () => login(false),
    async signOut() {
      if (!owner || changing) return;
      changing = true;
      clearTimeout(timer);
      try {
        await flushLocal();
        await running;
        // Supabase local sign-out is only for this browser session.
        if (navigator.onLine) {
          await ownSession();
          const { error } = await client.auth.signOut({ scope: "local" });
          if (error) throw error;
        }
        await clearAccount();
      } finally {
        changing = false;
      }
    },
  };

  const account: AndroidBackupAccount = {
    deletesLocalProfile: true,
    async getState() { return !owner ? "hidden" : pendingDeletion ? "pending" : "active"; },
    async deleteAccount() {
      if (!owner || changing) throw new Error("Account unavailable");
      changing = true;
      clearTimeout(timer);
      try {
        await flushLocal();
        await running;
        const active = await ownSession();
        await store.authStorage.setItem(deletionKey, "pending");
        pendingDeletion = true;
        await rpc(active, "delete_android_account");
        await client.auth.signOut({ scope: "local" }).catch(() => {});
        store.close();
        indexedDB.deleteDatabase(accountName!);
        await clearAccount();
      } finally { changing = false; }
    },
  };
  return { store: displayedStore, google, account, notify, setBeforeAccountChange(flush: () => Promise<void>) { flushLocal = flush; } };
}
