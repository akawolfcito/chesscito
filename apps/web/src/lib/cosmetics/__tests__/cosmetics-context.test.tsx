import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";

const mocks = vi.hoisted(() => ({
  address: "0x0000000000000000000000000000000000000011" as string | undefined,
  session: null as null | { token: string; wallet: string; surface: "learn" | "play"; expiresAt: number; maxSaves: number },
  ensure: vi.fn(), sign: vi.fn(), clear: vi.fn(),
}));
vi.mock("wagmi", () => ({ useAccount: () => ({ address: mocks.address }), useSignMessage: () => ({ signMessageAsync: mocks.sign }) }));
vi.mock("@/lib/scores/session-client", () => ({
  peekUsableScoreSession: () => mocks.session,
  ensureScoreSession: mocks.ensure, clearScoreSession: mocks.clear,
}));
import { CosmeticsProvider, useCosmetics } from "../cosmetics-context";
import { GameBoard } from "@/lib/game/game-board";
const surface = process.env.NEXT_PUBLIC_CHESSCITO_MODE === "play" ? "play" : "learn";
const product = { id: "celestial-board", name: "Celestial Board", category: "board" as const, pricePeones: 15, version: 2, assetKey: "celestial-board", assetsReady: true };
const state = { products: [product], ownedProductIds: [product.id], equippedProductId: product.id, balance: 20 };
function response(value: unknown, status = 200) { return new Response(JSON.stringify(value), { status }); }
function Probe() {
  const c = useCosmetics();
  const [moves, setMoves] = useState(0);
  return <><output data-testid="state">{JSON.stringify({ owned: c.ownedProductIds, equipped: c.equippedProductId, balance: c.balance, status: c.status, authenticated: c.authenticated, error: c.error })}</output>
    <button onClick={() => void c.authenticate()}>Authenticate</button>
    <button onClick={() => void c.purchase(product)}>Buy</button>
    <button onClick={() => void c.equip(null)}>Restore</button>
    <button onClick={() => setMoves(moves + 1)}>Move {moves}</button><GameBoard /></>;
}
function snapshot() { return JSON.parse(screen.getByTestId("state").textContent!); }
let network: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_COSMETIC_SHOP_ENABLED", "true");
  mocks.address = "0x0000000000000000000000000000000000000011";
  mocks.session = { token: "local-test-only", wallet: mocks.address, surface, expiresAt: 9999999999, maxSaves: 0 };
  mocks.ensure.mockReset(); mocks.clear.mockReset(); mocks.sign.mockReset();
  mocks.ensure.mockResolvedValue({ ok: true, session: mocks.session });
  network = vi.fn(async (url: string) => url.endsWith("catalog") ? response({ products: [product], salesEnabled: true }) : response(state));
  vi.stubGlobal("fetch", network);
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("cosmetic state lifecycle", () => {
  it("does nothing when rollout is disabled", () => {
    vi.stubEnv("NEXT_PUBLIC_COSMETIC_SHOP_ENABLED", "false");
    render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    expect(network).not.toHaveBeenCalled();
    expect(mocks.ensure).not.toHaveBeenCalled();
  });
  it("loads persisted ownership/equipment once and never reads it on moves", async () => {
    const view = render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(snapshot().equipped).toBe(product.id));
    expect(view.container.querySelector("[data-board-cosmetic]")).toHaveAttribute("data-board-cosmetic", "equipped");
    const calls = network.mock.calls.length;
    fireEvent.click(screen.getByText("Move 0")); fireEvent.click(screen.getByText("Move 1"));
    expect(network).toHaveBeenCalledTimes(calls);
    expect(mocks.ensure).not.toHaveBeenCalled();
    view.unmount();
    render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(snapshot().equipped).toBe(product.id));
    expect(snapshot().owned).toEqual([product.id]);
  });
  it("recovers permanent property from server on a fresh device only after explicit authorization", async () => {
    mocks.session = null;
    render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(snapshot().status).toBe("ready"));
    expect(snapshot().owned).toEqual([]); expect(mocks.ensure).not.toHaveBeenCalled();
    mocks.ensure.mockResolvedValue({ ok: true, session: { token: "local-test-only", wallet: mocks.address, surface } });
    fireEvent.click(screen.getByText("Authenticate"));
    await waitFor(() => expect(snapshot().owned).toEqual([product.id]));
  });
  it("keeps an owned equipped board when the public catalog is unreachable", async () => {
    network.mockImplementation(async (url: string) => {
      if (url.endsWith("catalog")) throw new Error("offline");
      return response(state);
    });
    render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(snapshot().equipped).toBe(product.id));
    expect(snapshot().status).toBe("ready");
  });
  it("falls back without blocking gameplay when all cosmetic reads fail", async () => {
    network.mockRejectedValue(new Error("offline"));
    const view = render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(snapshot().status).toBe("unavailable"));
    expect(view.getAllByRole("gridcell")).toHaveLength(64);
    expect(view.container.querySelector("[data-board-cosmetic]")).toHaveAttribute("data-board-cosmetic", "default");
  });
  it("deduplicates a pending double click and reuses the key after a lost response", async () => {
    let release: (() => void) | undefined;
    const keys: string[] = [];
    network.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith("catalog")) return response({ products: [product], salesEnabled: true });
      if (url.endsWith("purchase")) {
        keys.push(JSON.parse(init?.body as string).idempotencyKey);
        if (keys.length === 1) { await new Promise<void>((resolve) => { release = resolve; }); throw new Error("network"); }
        return response({ productId: product.id, owned: true, balance: 5 });
      }
      return response({ ...state, ownedProductIds: keys.length > 1 ? [product.id] : [], equippedProductId: null });
    });
    render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(snapshot().status).toBe("ready"));
    fireEvent.click(screen.getByText("Buy")); fireEvent.click(screen.getByText("Buy"));
    await waitFor(() => expect(keys).toHaveLength(1));
    await act(async () => release!());
    await waitFor(() => expect(snapshot().error).toBe("network"));
    fireEvent.click(screen.getByText("Buy"));
    await waitFor(() => expect(snapshot().owned).toEqual([product.id]));
    expect(keys).toHaveLength(2); expect(keys[0]).toBe(keys[1]);
  });
  it("hydrates saved equipment after duplicate purchase authentication on a new device", async () => {
    mocks.session = null;
    mocks.ensure.mockResolvedValue({ ok: true, session: { token: "local-test-only", wallet: mocks.address, surface } });
    network.mockImplementation(async (url: string) => {
      if (url.endsWith("catalog")) return response({ products: [product], salesEnabled: true });
      if (url.endsWith("purchase")) return response({ productId: product.id, owned: true, duplicate: true, balance: 20 });
      return response(state);
    });
    render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(snapshot().status).toBe("ready"));
    expect(snapshot().equipped).toBeNull();
    fireEvent.click(screen.getByText("Buy"));
    await waitFor(() => expect(snapshot().equipped).toBe(product.id));
    expect(snapshot().authenticated).toBe(true);
  });
  it("does not let an old wallet price-change reply invalidate a new wallet load", async () => {
    let completePurchase: ((value: Response) => void) | undefined;
    let completeCatalog: ((value: Response) => void) | undefined;
    let catalogs = 0;
    network.mockImplementation(async (url: string) => {
      if (url.endsWith("catalog")) {
        catalogs++;
        if (catalogs === 2) return await new Promise<Response>((resolve) => { completeCatalog = resolve; });
        return response({ products: [product], salesEnabled: true });
      }
      if (url.endsWith("purchase")) return await new Promise<Response>((resolve) => { completePurchase = resolve; });
      return response(state);
    });
    const view = render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(snapshot().status).toBe("ready"));
    fireEvent.click(screen.getByText("Buy"));
    await waitFor(() => expect(completePurchase).toBeDefined());
    mocks.address = "0x0000000000000000000000000000000000000022"; mocks.session = null;
    view.rerender(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(completeCatalog).toBeDefined());
    await act(async () => completePurchase!(response({ error: "price_changed" }, 409)));
    await act(async () => completeCatalog!(response({ products: [product], salesEnabled: true })));
    await waitFor(() => expect(snapshot().status).toBe("ready"));
    expect(catalogs).toBe(2); expect(snapshot().owned).toEqual([]);
  });
  it("rejects a globally coalesced authorization belonging to another wallet", async () => {
    render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(snapshot().status).toBe("ready"));
    mocks.ensure.mockResolvedValue({ ok: true, session: { ...mocks.session, wallet: "0x0000000000000000000000000000000000000022" } });
    fireEvent.click(screen.getByText("Buy"));
    await waitFor(() => expect(snapshot().error).toBe("invalid_session"));
    expect(network.mock.calls.filter(([url]) => String(url).endsWith("purchase"))).toHaveLength(0);
  });
  it("clears visible ownership immediately when wallet changes", async () => {
    const view = render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(snapshot().owned).toEqual([product.id]));
    mocks.address = "0x0000000000000000000000000000000000000022";
    mocks.session = null;
    view.rerender(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    expect(snapshot().owned).toEqual([]);
    await waitFor(() => expect(snapshot().status).toBe("ready"));
    expect(snapshot().equipped).toBeNull();
  });
  it("restores the server preference and free renderer", async () => {
    network.mockImplementation(async (url: string) => {
      if (url.endsWith("catalog")) return response({ products: [product], salesEnabled: true });
      if (url.endsWith("equip")) return response({ equippedProductId: null });
      return response(state);
    });
    const view = render(<CosmeticsProvider><Probe /></CosmeticsProvider>);
    await waitFor(() => expect(snapshot().equipped).toBe(product.id));
    fireEvent.click(screen.getByText("Restore"));
    await waitFor(() => expect(snapshot().equipped).toBeNull());
    expect(view.container.querySelector("[data-board-cosmetic]")).toHaveAttribute("data-board-cosmetic", "default");
  });
});
