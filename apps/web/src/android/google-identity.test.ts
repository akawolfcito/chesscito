import { describe, expect, it, vi } from "vitest";
import { createOAuthSessionStorage, GOOGLE_REDIRECT, QA_GOOGLE_REDIRECT, readGoogleCallback, startGoogleIdentity } from "./google-identity";
import type { GoogleOAuthBridge } from "./google-identity";

const SESSION_KEY = "learn-fixture";
const PROJECT_CALLBACK = "https://learnfixture.supabase.co/auth/v1/callback";
const AUTHORIZATION = "https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=" +
  encodeURIComponent(PROJECT_CALLBACK);
const CODE = "00000000-0000-0000-0000-000000000000";
const GUEST = { id: "guest-owner", is_anonymous: true, identities: [] };
const LINKED = { id: GUEST.id, is_anonymous: false, identities: [{ provider: "google" }] };

function setup(
  exchangedUser = LINKED,
  recovery?: Parameters<typeof startGoogleIdentity>[5],
  redirect?: string,
) {
  const records = new Map<string, string>([[SESSION_KEY, JSON.stringify({ user: GUEST })]]);
  const durable = {
    getItem: async (key: string) => records.get(key) ?? null,
    setItem: async (key: string, value: string) => { records.set(key, value); },
    removeItem: async (key: string) => { records.delete(key); },
  };
  const persistence = createOAuthSessionStorage(durable, SESSION_KEY);
  let onCallback = (_url: string) => {};
  let redirectTo: string;
  const open = vi.fn().mockResolvedValue(undefined);
  const bridge: GoogleOAuthBridge = {
    redirect,
    open,
    getLaunchUrl: async () => null,
    addListener: async (handler) => {
      onCallback = handler;
      return { remove: async () => {} };
    },
  };
  const auth = {
    getSession: vi.fn(async () => {
      const raw = await durable.getItem(SESSION_KEY);
      return { data: { session: raw ? JSON.parse(raw) : null }, error: null };
    }),
    signInAnonymously: vi.fn(),
    linkIdentity: vi.fn(async (credentials: { options: { redirectTo: string } }) => {
      redirectTo = credentials.options.redirectTo;
      return { data: { url: AUTHORIZATION }, error: null };
    }),
    signInWithOAuth: vi.fn(async (credentials: { options: { redirectTo: string } }) => {
      redirectTo = credentials.options.redirectTo;
      return { data: { url: "https://learnfixture.supabase.co/auth/v1/authorize" }, error: null };
    }),
    exchangeCodeForSession: vi.fn(async () => {
      const session = { user: exchangedUser, provider_token: "fixture", provider_refresh_token: "fixture" };
      await persistence.storage.setItem(SESSION_KEY, JSON.stringify(session));
      return { data: { user: exchangedUser, session }, error: null };
    }),
  };
  const identity = startGoogleIdentity(
    auth as unknown as Parameters<typeof startGoogleIdentity>[0],
    persistence,
    SESSION_KEY,
    bridge,
    { authorizationCallback: PROJECT_CALLBACK, beforeAuth: async () => {}, onSettled() {} },
    recovery,
  );
  return {
    identity,
    durable,
    auth,
    open,
    incoming: (suffix: string) => onCallback(redirectTo + suffix),
    unsolicited: (url: string) => onCallback(url),
  };
}

describe("Android Google identity", () => {
  it("uses the installed QA package callback and rejects the main app callback", async () => {
    const { auth, identity, incoming, unsolicited } = setup(LINKED, undefined, QA_GOOGLE_REDIRECT);
    await identity.linkGoogle();
    const { redirectTo } = auth.linkIdentity.mock.calls[0][0].options;
    expect(redirectTo).toMatch(/^com\.chesscito\.learn\.qa214:\/\/auth\/callback\?flow=[a-f0-9]{32}$/);
    unsolicited(redirectTo.replace(QA_GOOGLE_REDIRECT, GOOGLE_REDIRECT) + "&code=" + CODE);
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
    incoming("&code=" + CODE);
    await vi.waitFor(() => expect(auth.exchangeCodeForSession).toHaveBeenCalledOnce());
  });

  it("only exchanges the pending PKCE callback, approves the same guest UUID and strips provider tokens", async () => {
    const { identity, auth, durable, open, incoming, unsolicited } = setup();
    await identity.linkGoogle();
    expect(open).toHaveBeenCalledExactlyOnceWith(AUTHORIZATION);
    expect(auth.linkIdentity).toHaveBeenCalledWith(
      expect.objectContaining({ options: expect.objectContaining({ scopes: "openid" }) }),
    );
    unsolicited(GOOGLE_REDIRECT + "?flow=" + "0".repeat(32) + "&code=" + CODE);
    await vi.waitFor(() => expect(identity.busy).toBe(false));
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();

    incoming("&code=" + CODE);
    await vi.waitFor(async () => expect(await identity.getState()).toBe("linked"));
    expect(auth.exchangeCodeForSession).toHaveBeenCalledExactlyOnceWith(CODE);
    expect(JSON.parse((await durable.getItem(SESSION_KEY))!)).toEqual({ user: LINKED });
    identity.stop();
  });

  it("does not start account recovery when its server safeguards have not been enabled", async () => {
    const { identity, auth, open } = setup();
    expect(identity.canRestore()).toBe(false);
    await expect(identity.restoreWithGoogle()).rejects.toThrow("Unable to start");
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    identity.stop();
  });

  it("keeps the old session when an exchanged UUID differs", async () => {
    const { identity, durable, incoming } = setup({ ...LINKED, id: "other-owner" });
    await identity.linkGoogle();
    incoming("&code=" + CODE);
    await vi.waitFor(() => expect(identity.getIssue()).toBe("failed"));
    expect(JSON.parse((await durable.getItem(SESSION_KEY))!)).toEqual({ user: GUEST });
    identity.stop();
  });

  it("recognizes the legacy error mirror and refuses fragments carrying secrets", () => {
    const callback = GOOGLE_REDIRECT + "?flow=" + "b".repeat(32);
    expect(readGoogleCallback(callback + "&error=access_denied#error=access_denied&sb=")?.issue).toBe("cancelled");
    expect(readGoogleCallback(callback + "&error=access_denied#access_token=fixture")).toBeNull();
    expect(readGoogleCallback(callback + "&code=" + CODE + "#sb=")).toBeNull();
  });

  it("distinguishes the hosted signup guard from a user cancellation", () => {
    const callback = GOOGLE_REDIRECT + "?flow=" + "b".repeat(32);
    const query = new URLSearchParams({
      error: "access_denied",
      error_description: "Google recovery requires an existing linked Chesscito account.",
    });
    expect(readGoogleCallback(callback + "&" + query)?.issue).toBe("restore-unavailable");
    expect(readGoogleCallback(callback + "&error=access_denied")?.issue).toBe("cancelled");
  });

  it("preserves the guest on an identity conflict without exchanging a token", async () => {
    const { identity, auth, incoming } = setup();
    await identity.linkGoogle();
    incoming("&error_code=identity_already_exists#error_code=identity_already_exists&sb=");
    await vi.waitFor(() => expect(identity.getIssue()).toBe("conflict"));
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(await identity.getState()).toBe("guest");
    identity.stop();
  });

  it("rechecks local progress at callback before trying to restore another account", async () => {
    let blank = true;
    const restore = vi.fn().mockResolvedValue(true);
    const { identity, incoming, auth } = setup({ ...LINKED, id: "restored-owner" }, {
      canRestore: () => blank,
      authorizeUrl: () => true,
      restore,
    });
    await identity.restoreWithGoogle();
    blank = false;
    incoming("&code=" + CODE);
    await vi.waitFor(() => expect(identity.getIssue()).toBe("restore-unavailable"));
    expect(auth.exchangeCodeForSession).not.toHaveBeenCalled();
    expect(restore).not.toHaveBeenCalled();
    identity.stop();
  });

  it("leaves the original session active when cloud recovery fails", async () => {
    const restore = vi.fn().mockResolvedValue(false);
    const { identity, durable, incoming } = setup({ ...LINKED, id: "restored-owner" }, {
      canRestore: () => true,
      authorizeUrl: () => true,
      restore,
    });
    await identity.restoreWithGoogle();
    incoming("&code=" + CODE);
    await vi.waitFor(() => expect(identity.getIssue()).toBe("restore-unavailable"));
    expect(restore).toHaveBeenCalledOnce();
    expect(JSON.parse((await durable.getItem(SESSION_KEY))!)).toEqual({ user: GUEST });
    expect(identity.wasRestored()).toBe(false);
    identity.stop();
  });
});
