import type { Session, SupabaseClient, User } from "@supabase/supabase-js";
import type { AndroidProgressStore } from "./progress-store";

export const GOOGLE_REDIRECT = "com.chesscito.learn://auth/callback";
export const QA_GOOGLE_REDIRECT = "com.chesscito.learn.qa214://auth/callback";
const FLOW_TTL_MS = 10 * 60_000;
// Keep this marker in sync with the Before User Created hook.
const RECOVERY_REQUIRES_LINK = "Google recovery requires an existing linked Chesscito account.";

export type GoogleIdentityState = "guest" | "linked" | "unavailable";
export type GoogleIdentityIssue = "cancelled" | "conflict" | "failed" | "restore-unavailable";

export type GoogleOAuthBridge = {
  redirect?: string;
  open(url: string): Promise<void>;
  getLaunchUrl(): Promise<string | null>;
  addListener(handler: (url: string) => void): Promise<{ remove(): Promise<void> }>;
};

type AuthStorage = AndroidProgressStore["authStorage"];
type Auth = Pick<
  SupabaseClient["auth"],
  "getSession" | "signInAnonymously" | "linkIdentity" | "signInWithOAuth" | "exchangeCodeForSession"
>;

type LinkMode = "link" | "restore";
type PendingLink = { mode: LinkMode; owner: string | null; nonce: string; startedAt: number };
type Restore = {
  canRestore(): boolean;
  authorizeUrl(value: string, redirectTo: string): boolean;
  restore(session: Session, stagedSession: string): Promise<boolean>;
};

export function readGoogleCallback(value: string, redirect = GOOGLE_REDIRECT) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (
    url.protocol !== new URL(redirect).protocol ||
    url.hostname !== "auth" ||
    url.pathname !== "/callback" ||
    url.username || url.password || url.port
  ) return null;

  const flows = url.searchParams.getAll("flow");
  const [nonce] = flows;
  if (flows.length !== 1 || !/^[a-f0-9]{32}$/.test(nonce)) return null;

  const errorCodes = url.searchParams.getAll("error_code");
  const errors = url.searchParams.getAll("error");
  const codes = url.searchParams.getAll("code");
  if (["access_token", "refresh_token", "provider_token", "provider_refresh_token"].some(
    (key) => url.searchParams.has(key),
  )) return null;

  if ((errorCodes.length || errors.length) && !codes.length) {
    if (errorCodes.length > 1 || errors.length > 1) return null;
    // GoTrue mirrors non-secret error fields in a legacy fragment. Use only
    // the query fields for reporting and reject unexpected fragment fields.
    const allowed = new Set(["error", "error_code", "error_description", "sb"]);
    let unexpected = false;
    new URLSearchParams(url.hash.slice(1)).forEach((_value, key) => {
      if (!allowed.has(key)) unexpected = true;
    });
    if (unexpected) return null;

    let issue: GoogleIdentityIssue = "failed";
    if (url.searchParams.get("error_description") === RECOVERY_REQUIRES_LINK) issue = "restore-unavailable";
    else if (errorCodes[0] === "identity_already_exists") issue = "conflict";
    else if (errorCodes[0] === "access_denied" || errors[0] === "access_denied") issue = "cancelled";
    return { nonce, code: null, issue };
  }

  if (codes.length !== 1 || errorCodes.length || errors.length || url.hash ||
    !/^[a-zA-Z0-9_-]{20,256}$/.test(codes[0])) return null;
  return { nonce, code: codes[0], issue: null };
}

export function isGoogleUser(user: User | null | undefined): boolean {
  return !!user && user.is_anonymous === false && !!user.identities?.some(({ provider }) => provider === "google");
}

export function isGoogleAuthorization(value: string, expectedCallback: string): boolean {
  const url = new URL(value);
  return url.origin === "https://accounts.google.com" &&
    ["/o/oauth2/auth", "/o/oauth2/v2/auth"].includes(url.pathname) &&
    !url.username && !url.password && !url.hash &&
    url.searchParams.get("redirect_uri") === expectedCallback;
}

function cleanSession(value: string): string {
  const data: unknown = JSON.parse(value);
  if (!data || typeof data !== "object") throw new Error("Invalid account session");
  const publicSession = { ...data } as Record<string, unknown>;
  delete publicSession.provider_token;
  delete publicSession.provider_refresh_token;
  return JSON.stringify(publicSession);
}

/** GoTrue writes a session during exchange. Defer that write until the caller
 * verifies the UUID and linked provider. Its PKCE verifier remains durable. */
export function createOAuthSessionStorage(base: AuthStorage, sessionKey: string) {
  let stage: { value: string | undefined } | null = null;
  const storage: AuthStorage = {
    getItem: (key) => base.getItem(key),
    async setItem(key, value) {
      if (key === sessionKey && stage) {
        stage.value = cleanSession(value);
        return;
      }
      await base.setItem(key, value);
    },
    async removeItem(key) {
      if (key === sessionKey && stage) return;
      await base.removeItem(key);
    },
  };
  return {
    storage,
    get pending() { return stage !== null; },
    async exchange(
      confirmOwner: () => Promise<boolean>,
      commit = (value: string) => base.setItem(sessionKey, value).then(() => true),
    ) {
      if (stage) return false;
      stage = { value: undefined };
      try {
        if (!(await confirmOwner()) || !stage.value) return false;
        return await commit(stage.value);
      } finally {
        stage = null;
      }
    },
  };
}

export function startGoogleIdentity(
  auth: Auth,
  persistence: ReturnType<typeof createOAuthSessionStorage>,
  storageKey: string,
  bridge: GoogleOAuthBridge,
  lifecycle: {
    authorizationCallback: string;
    beforeAuth(): Promise<void>;
    beforeLink?(owner: string | null): Promise<void>;
    onSettled(): void;
  },
  recovery?: Restore,
) {
  const redirect = bridge.redirect ?? GOOGLE_REDIRECT;
  const metadataKey = storageKey + ":google-link";
  const listeners = new Set<() => void>();
  let starting = false;
  let handling = false;
  let deferredCallback: string | null = null;
  let restored = false;
  let stopped = false;
  let issue: GoogleIdentityIssue | null = null;
  const emit = () => { for (const listener of listeners) listener(); };

  async function getState(): Promise<GoogleIdentityState> {
    if (stopped) return "unavailable";
    try {
      const { data, error } = await auth.getSession();
      if (error) return "unavailable";
      return isGoogleUser(data.session?.user) ? "linked" : "guest";
    } catch {
      return "unavailable";
    }
  }

  async function finish(value: string) {
    const callback = readGoogleCallback(value, redirect);
    if (!callback || stopped || handling) return;
    if (starting) {
      deferredCallback = value;
      return;
    }
    handling = true;
    let ownedFlow = false;
    try {
      const raw = await persistence.storage.getItem(metadataKey);
      const flow: PendingLink | null = raw ? JSON.parse(raw) : null;
      if (!flow || flow.nonce !== callback.nonce || Date.now() - flow.startedAt > FLOW_TTL_MS) return;
      ownedFlow = true;
      await lifecycle.beforeAuth();
      if (callback.issue) {
        issue = callback.issue;
        return;
      }
      const { data, error } = await auth.getSession();
      if (error || (data.session?.user.id ?? null) !== flow.owner || !callback.code ||
        (flow.mode === "restore" && !recovery?.canRestore())) {
        issue = flow.mode === "restore" ? "restore-unavailable" : "failed";
        return;
      }
      const code = callback.code;
      let recoveredSession: Session | null = null;
      const approved = await persistence.exchange(async () => {
        const { data, error } = await auth.exchangeCodeForSession(code);
        if (error || !data.session || !isGoogleUser(data.user)) return false;
        if (flow.mode === "link") return data.user?.id === flow.owner;
        recoveredSession = data.session;
        return true;
      }, flow.mode === "restore" ? async (stagedSession) => (
        !!recoveredSession && !!recovery && recovery.restore(recoveredSession, stagedSession)
      ) : undefined);
      if (approved && flow.mode === "restore") restored = true;
      issue = approved ? null : flow.mode === "restore" ? "restore-unavailable" : "failed";
    } catch {
      issue = "failed";
    } finally {
      if (ownedFlow) {
        await persistence.storage.removeItem(metadataKey).catch(() => {});
        await persistence.storage.removeItem(storageKey + "-code-verifier").catch(() => {});
      }
      handling = false;
      lifecycle.onSettled();
      emit();
    }
  }

  const listener = bridge.addListener((url) => { void finish(url); }).then(async (handle) => {
    if (stopped) {
      await handle.remove();
      return null;
    }
    const initialUrl = await bridge.getLaunchUrl().catch(() => null);
    if (initialUrl) void finish(initialUrl);
    return handle;
  }).catch(() => null);

  async function begin(mode: LinkMode) {
    if (stopped || starting || handling) return;
    starting = true;
    issue = null;
    try {
      if (!(await listener)) throw new Error("Android Google callback listener unavailable");
      await lifecycle.beforeAuth();
      const { data, error } = await auth.getSession();
      if (error) throw error;
      let user = data.session?.user;
      if (isGoogleUser(user)) return;
      if (mode === "link") await lifecycle.beforeLink?.(user?.id ?? null);
      if (mode === "link" && !user) {
        const anonymous = await auth.signInAnonymously();
        if (anonymous.error) throw anonymous.error;
        user = anonymous.data.user ?? undefined;
      }
      if ((mode === "link" && !user?.is_anonymous) ||
        (mode === "restore" && (!recovery?.canRestore() || (user && !user.is_anonymous)))) {
        throw new Error("The current profile cannot start this operation");
      }

      const bytes = crypto.getRandomValues(new Uint8Array(16));
      const nonce = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
      const redirectTo = redirect + "?flow=" + nonce;
      const credentials = { provider: "google" as const, options: { skipBrowserRedirect: true, redirectTo, scopes: "openid" } };
      const { data: result, error: authError } = mode === "link"
        ? await auth.linkIdentity(credentials)
        : await auth.signInWithOAuth(credentials);
      if (authError || !result.url || (mode === "link"
        ? !isGoogleAuthorization(result.url, lifecycle.authorizationCallback)
        : !recovery?.authorizeUrl(result.url, redirectTo))) {
        throw new Error("Google authorization is unavailable");
      }
      const flow: PendingLink = { mode, owner: user?.id ?? null, nonce, startedAt: Date.now() };
      await persistence.storage.setItem(metadataKey, JSON.stringify(flow));
      await bridge.open(result.url);
    } catch {
      issue = mode === "restore" ? "restore-unavailable" : "failed";
      await persistence.storage.removeItem(metadataKey).catch(() => {});
      await persistence.storage.removeItem(storageKey + "-code-verifier").catch(() => {});
      throw new Error("Unable to start Google account authorization");
    } finally {
      starting = false;
      lifecycle.onSettled();
      emit();
      const callback = deferredCallback;
      deferredCallback = null;
      if (callback) void finish(callback);
    }
  }

  return {
    getState,
    getIssue: () => issue,
    canRestore: () => recovery?.canRestore() ?? false,
    wasRestored: () => restored,
    get busy() { return starting || handling; },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    linkGoogle: () => begin("link"),
    restoreWithGoogle: () => begin("restore"),
    stop() {
      stopped = true;
      listeners.clear();
      void listener.then((handle) => handle?.remove()).catch(() => {});
    },
  };
}

export type AndroidGoogleIdentity = ReturnType<typeof startGoogleIdentity>;
