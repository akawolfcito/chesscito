/**
 * Tests for usePeonesBalance — Sprint 3 commit G of Training
 * Economy Alpha (2026-06-07). Pure read-only hook. wagmi mocked
 * so the test can toggle guest vs connected per-test; fetch
 * injected so no network round-trip happens.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const useAccountMock = vi.hoisted(() => vi.fn());
vi.mock("wagmi", () => ({
  useAccount: useAccountMock,
}));

import { act, renderHook, waitFor } from "@testing-library/react";

import { usePeonesBalance } from "@/lib/peones/use-peones-balance";
import { dispatchPeonesChange } from "@/lib/peones/peones-events";
import { PEONES_DAILY_CAP } from "@/lib/peones/types";

const W = "0xabcdef0123456789abcdef0123456789abcdef01";
const W_UPPER = "0xABCDEF0123456789ABCDEF0123456789ABCDEF01";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  useAccountMock.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("usePeonesBalance — guest path", () => {
  it("returns guest state without fetching when no wallet is connected", async () => {
    useAccountMock.mockReturnValue({ isConnected: false, address: undefined });
    const fetchImpl = vi.fn();

    const { result } = renderHook(() => usePeonesBalance({ fetchImpl }));

    expect(result.current.state).toEqual({ kind: "guest" });
    await Promise.resolve();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns guest state when address is undefined even if isConnected=true", async () => {
    useAccountMock.mockReturnValue({ isConnected: true, address: undefined });
    const fetchImpl = vi.fn();

    const { result } = renderHook(() => usePeonesBalance({ fetchImpl }));

    await Promise.resolve();
    expect(result.current.state).toEqual({ kind: "guest" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("usePeonesBalance — connected success", () => {
  it("fetches the balance with a normalised lowercase wallet", async () => {
    useAccountMock.mockReturnValue({ isConnected: true, address: W_UPPER });
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        wallet: W,
        balance: 12,
        dailyEarnedCapped: 6,
        dailyCap: 10,
        lastEventAt: "2026-06-07T10:00:00Z",
      }),
    );

    const { result } = renderHook(() => usePeonesBalance({ fetchImpl }));

    await waitFor(() => expect(result.current.state.kind).toBe("success"));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(
      `/api/peones/balance?wallet=${encodeURIComponent(W)}`,
      { cache: "no-store" },
    );

    expect(result.current.state).toEqual({
      kind: "success",
      balance: 12,
      dailyEarnedCapped: 6,
      dailyCap: 10,
      lastEventAt: "2026-06-07T10:00:00Z",
    });
  });

  it("keeps the confirmed balance when an earlier read resolves last", async () => {
    useAccountMock.mockReturnValue({ isConnected: true, address: W });
    let resolveInitial!: (response: Response) => void;
    const initial = new Promise<Response>((resolve) => { resolveInitial = resolve; });
    const fetchImpl = vi.fn()
      .mockReturnValueOnce(initial)
      .mockResolvedValueOnce(jsonResponse({ balance: 174 }));
    const { result } = renderHook(() => usePeonesBalance({ fetchImpl }));

    act(() => dispatchPeonesChange("hint"));
    await waitFor(() => expect(result.current.state).toMatchObject({ balance: 174 }));
    await act(async () => resolveInitial(jsonResponse({ balance: 175 })));
    expect(result.current.state).toMatchObject({ balance: 174 });
  });

  it("falls back to dailyCap=PEONES_DAILY_CAP when the response omits it", async () => {
    useAccountMock.mockReturnValue({ isConnected: true, address: W });
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({ balance: 0, dailyEarnedCapped: 0 }),
    );

    const { result } = renderHook(() => usePeonesBalance({ fetchImpl }));

    await waitFor(() => expect(result.current.state.kind).toBe("success"));
    expect(result.current.state).toMatchObject({
      kind: "success",
      balance: 0,
      dailyCap: PEONES_DAILY_CAP,
      lastEventAt: null,
    });
  });
});

describe("usePeonesBalance — error paths (non-aggressive)", () => {
  it("returns error on a network fault — chip will render the discrete fallback", async () => {
    useAccountMock.mockReturnValue({ isConnected: true, address: W });
    const fetchImpl = vi.fn().mockRejectedValue(new Error("network down"));

    const { result } = renderHook(() => usePeonesBalance({ fetchImpl }));

    await waitFor(() => expect(result.current.state.kind).toBe("error"));
  });

  it("returns error on a 500 response — pre-migration safe", async () => {
    useAccountMock.mockReturnValue({ isConnected: true, address: W });
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({ error: "ledger_unavailable" }, 500),
    );

    const { result } = renderHook(() => usePeonesBalance({ fetchImpl }));

    await waitFor(() => expect(result.current.state.kind).toBe("error"));
  });

  it("returns error on bad JSON without throwing into the render", async () => {
    useAccountMock.mockReturnValue({ isConnected: true, address: W });
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response("not-json", { status: 200 }),
    );

    const { result } = renderHook(() => usePeonesBalance({ fetchImpl }));

    await waitFor(() => expect(result.current.state.kind).toBe("error"));
  });
});

describe("usePeonesBalance — refetch behaviour", () => {
  it("refetch triggers a second network call and updates state", async () => {
    useAccountMock.mockReturnValue({ isConnected: true, address: W });
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ balance: 1, dailyEarnedCapped: 1, dailyCap: 10 }))
      .mockResolvedValueOnce(jsonResponse({ balance: 4, dailyEarnedCapped: 4, dailyCap: 10 }));

    const { result } = renderHook(() => usePeonesBalance({ fetchImpl }));

    await waitFor(() => expect(result.current.state).toMatchObject({ kind: "success", balance: 1 }));

    await act(async () => {
      await result.current.refetch();
    });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(result.current.state).toMatchObject({ kind: "success", balance: 4 });
  });

  it("does NOT poll on its own (no interval) — fetch is called exactly once after mount", async () => {
    useAccountMock.mockReturnValue({ isConnected: true, address: W });
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({ balance: 7, dailyEarnedCapped: 3, dailyCap: 10 }),
    );

    renderHook(() => usePeonesBalance({ fetchImpl }));
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));

    // Wait a beat — there's no interval, so the count stays at 1.
    await new Promise((r) => setTimeout(r, 60));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe("usePeonesBalance — reacts to the balance-change bus", () => {
  it("refetches and shows the new balance when a change is dispatched", async () => {
    useAccountMock.mockReturnValue({ isConnected: true, address: W });
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ balance: 12, dailyEarnedCapped: 0, dailyCap: 10 }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ balance: 10, dailyEarnedCapped: 0, dailyCap: 10 }),
      );

    const { result } = renderHook(() => usePeonesBalance({ fetchImpl }));
    await waitFor(() =>
      expect(result.current.state).toMatchObject({ kind: "success", balance: 12 }),
    );

    // A hint spend elsewhere in the tree debits 2 and signals the change.
    await act(async () => {
      dispatchPeonesChange();
    });

    await waitFor(() =>
      expect(result.current.state).toMatchObject({ kind: "success", balance: 10 }),
    );
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("guests stay guests — a dispatch issues no fetch", async () => {
    useAccountMock.mockReturnValue({ isConnected: false, address: undefined });
    const fetchImpl = vi.fn();

    const { result } = renderHook(() => usePeonesBalance({ fetchImpl }));
    expect(result.current.state).toEqual({ kind: "guest" });

    await act(async () => {
      dispatchPeonesChange();
    });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.current.state).toEqual({ kind: "guest" });
  });

  it("unsubscribes on unmount — a later dispatch does not refetch", async () => {
    useAccountMock.mockReturnValue({ isConnected: true, address: W });
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({ balance: 5, dailyEarnedCapped: 0, dailyCap: 10 }),
    );

    const { unmount } = renderHook(() => usePeonesBalance({ fetchImpl }));
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));

    unmount();
    dispatchPeonesChange();
    await new Promise((r) => setTimeout(r, 20));

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
