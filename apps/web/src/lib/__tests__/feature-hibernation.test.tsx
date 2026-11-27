// @vitest-environment jsdom
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const services = vi.hoisted(() => ({
  getRedis: vi.fn(),
  getSupabaseServer: vi.fn(),
  checkRateLimit: vi.fn(),
  enforceReadRateLimit: vi.fn(),
  importOriginModule: vi.fn(),
  enforceOrigin: vi.fn(),
  createPublicClient: vi.fn(),
}));
const account = vi.hoisted(() => ({ address: undefined as string | undefined }));

vi.mock("wagmi", () => ({ useAccount: () => account }));
vi.mock("@/lib/server/redis", () => ({ getRedis: services.getRedis }));
vi.mock("@/lib/supabase/server", () => ({ getSupabaseServer: services.getSupabaseServer }));
vi.mock("@/lib/server/rate-limit", () => ({
  checkRateLimit: services.checkRateLimit,
  enforceReadRateLimit: services.enforceReadRateLimit,
}));
vi.mock("@/lib/server/demo-signing", () => {
  services.importOriginModule();
  return { enforceOrigin: services.enforceOrigin };
});
vi.mock("viem", async (original) => ({
  ...await original<typeof import("viem")>(),
  createPublicClient: services.createPublicClient,
}));

import { GET as readFounder } from "@/app/api/founder-status/route";
import { GET as readInbox, PATCH as patchInbox } from "@/app/api/inbox/route";
import { GET as readCredits } from "@/app/api/coach/credits/route";
import { isFounderBadgeEnabled, isInboxEnabled } from "@/lib/feature-flags";
import { useFounderStatus } from "@/lib/founder/use-founder-status";
import { useInbox } from "@/lib/inbox/use-inbox";
import { useCoachCredits } from "@/lib/coach/use-coach-credits";

const firstWallet = "0x0000000000000000000000000000000000000001";
const secondWallet = "0x0000000000000000000000000000000000000002";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_CHESSCITO_LITE_MODE", "");
  vi.stubEnv("NEXT_PUBLIC_CHESSCITO_MODE", "play");
  vi.stubEnv("NEXT_PUBLIC_INBOX_ENABLED", undefined);
  vi.stubEnv("NEXT_PUBLIC_FOUNDER_BADGE_ENABLED", undefined);
  account.address = undefined;
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("hibernated features", () => {
  it("keeps mount, wallet changes, visibility and manual refresh quiet", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    localStorage.setItem(
      `chesscito:founder-active:${firstWallet}`,
      JSON.stringify({ active: true, ts: Date.now() }),
    );

    const { result, rerender } = renderHook(() => ({
      founder: useFounderStatus(),
      inbox: useInbox(account.address),
      coach: useCoachCredits(),
    }));

    account.address = firstWallet;
    rerender();
    account.address = secondWallet;
    rerender();

    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("online"));
      result.current.inbox.refresh();
      await result.current.inbox.markRead("message");
      await result.current.coach.refetch();
    });

    expect(fetch).not.toHaveBeenCalled();
    expect(result.current.founder).toBe(false);
    expect(result.current.inbox.state).toEqual({ status: "idle" });
    expect(result.current.coach.isLoading).toBe(false);
  });

  it("returns a paused response to old clients before touching any service", async () => {
    const url = `http://localhost/api/hibernation?wallet=${firstWallet}`;
    const requests = [
      [readFounder(new Request(url)), "founder_paused"],
      [readInbox(new Request(url)), "inbox_paused"],
      [patchInbox(new Request(url, { method: "PATCH", body: "invalid JSON" })), "inbox_paused"],
      [readCredits(new Request(url)), "coach_paused"],
    ] as const;

    for (const [request, error] of requests) {
      const response = await request;
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error });
    }
    for (const dependency of Object.values(services)) {
      expect(dependency).not.toHaveBeenCalled();
    }
  });

  it.each([
    ["play", false],
    ["learn", false],
    ["full", true],
  ] as const)("sets the correct defaults in %s mode", (mode, founderDefault) => {
    vi.stubEnv("NEXT_PUBLIC_CHESSCITO_MODE", mode);
    expect(isFounderBadgeEnabled()).toBe(founderDefault);
    expect(isInboxEnabled()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_FOUNDER_BADGE_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_INBOX_ENABLED", "true");
    expect(isFounderBadgeEnabled()).toBe(mode !== "learn");
    expect(isInboxEnabled()).toBe(true);
  });

  it("loads Founder and Inbox again when enabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_FOUNDER_BADGE_ENABLED", "true");
    vi.stubEnv("NEXT_PUBLIC_INBOX_ENABLED", "true");
    account.address = firstWallet;
    const fetch = vi.fn(async (url: string) => Response.json(
      url.startsWith("/api/inbox") ? { messages: [], unreadCount: 0 } : { ownsFounder: true },
    ));
    vi.stubGlobal("fetch", fetch);
    const { result } = renderHook(() => ({
      founder: useFounderStatus(),
      inbox: useInbox(firstWallet),
    }));

    await waitFor(() => expect(result.current.founder).toBe(true));
    expect(result.current.inbox.state.status).toBe("ok");
    expect(fetch.mock.calls.map(([url]) => url.split("?")[0])).toEqual([
      "/api/founder-status",
      "/api/inbox",
    ]);

    services.getSupabaseServer.mockReturnValue(null);
    const response = await readInbox(new Request(`http://localhost/api/inbox?wallet=${firstWallet}`));
    expect(response.status).toBe(503);
    expect(services.getSupabaseServer).toHaveBeenCalledOnce();
  });
});
