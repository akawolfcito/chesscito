import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ getSupabaseServer: vi.fn() }));
vi.mock("@/lib/server/demo-signing", () => ({ enforceOrigin: vi.fn(), getRequestIp: vi.fn(() => "127.0.0.1") }));
vi.mock("@/lib/server/rate-limit", () => ({ checkRateLimit: vi.fn() }));
vi.mock("@/lib/scores/spend-session-guard", () => ({ readSpendBearerToken: vi.fn(), resolveSpendSessionWallet: vi.fn() }));
vi.mock("@/lib/server/score-session-store", async () => {
  const { createHash } = await import("node:crypto");
  return { hashSessionToken: vi.fn((value: string) => createHash("sha256").update(value).digest("hex")) };
});
vi.mock("../flags", () => ({ isCosmeticSalesEnabled: vi.fn(), isLocalCosmeticPreview: vi.fn() }));

import { getSupabaseServer } from "@/lib/supabase/server";
import { enforceOrigin } from "@/lib/server/demo-signing";
import { checkRateLimit } from "@/lib/server/rate-limit";
import { readSpendBearerToken, resolveSpendSessionWallet } from "@/lib/scores/spend-session-guard";
import { hashSessionToken } from "@/lib/server/score-session-store";
import { isCosmeticSalesEnabled, isLocalCosmeticPreview } from "../flags";
import { GET as catalogRoute } from "@/app/api/cosmetics/catalog/route";
import { GET as stateRoute } from "@/app/api/cosmetics/state/route";
import { POST as purchaseRoute } from "@/app/api/cosmetics/purchase/route";
import { POST as equipRoute } from "@/app/api/cosmetics/equip/route";

const WALLET = `0x${"1".repeat(40)}`;
// Synthetic mocked session material, never a real issued credential.
const FIXTURE_SESSION = "synthetic-cosmetic-test-session";
const PRODUCT = { id: "celestial-board", name: "Celestial Board", category: "board", price_peones: 15,
  version: 1, asset_key: "celestial-board", assets_ready: true, enabled: true };
const PURCHASE = { productId: "celestial-board", expectedPrice: 15, expectedVersion: 1, idempotencyKey: "request-1" };
type QueryResult = { data: unknown; error: { message: string } | null };

function dbMock(overrides: Record<string, QueryResult> = {}) {
  const results: Record<string, QueryResult> = {
    cosmetic_products: { data: [PRODUCT], error: null },
    cosmetic_ownership: { data: [{ product_id: "celestial-board" }], error: null },
    cosmetic_preferences: { data: { board_product_id: "celestial-board" }, error: null },
    peones_balances: { data: { balance: 5 }, error: null },
    ...overrides,
  };
  const queries: Array<{ table: string; eq: ReturnType<typeof vi.fn>; in: ReturnType<typeof vi.fn> }> = [];
  const from = vi.fn((table: string) => {
    const result = results[table] ?? { data: null, error: null };
    const query = {
      select: vi.fn(), order: vi.fn(), eq: vi.fn(), in: vi.fn(), maybeSingle: vi.fn(),
      then(resolve: (value: QueryResult) => unknown) { return Promise.resolve(result).then(resolve); },
    };
    for (const method of [query.select, query.order, query.eq, query.in, query.maybeSingle]) method.mockReturnValue(query);
    queries.push({ table, eq: query.eq, in: query.in });
    return query;
  });
  const rpc = vi.fn().mockResolvedValue({ data: { productId: "celestial-board", owned: true, duplicate: false, ledgerId: 7, balance: 5 }, error: null });
  const db = { from, rpc } as unknown as NonNullable<ReturnType<typeof getSupabaseServer>>;
  vi.mocked(getSupabaseServer).mockReturnValue(db);
  return { db, from, rpc, queries };
}

function request(body: unknown = PURCHASE, method = "POST", path = "purchase") {
  return new Request(`http://localhost/api/cosmetics/${path}`, {
    method, ...(method === "POST" ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(enforceOrigin).mockReset();
  vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, outcome: "allowed", resetAt: null });
  vi.mocked(readSpendBearerToken).mockReturnValue(FIXTURE_SESSION);
  vi.mocked(resolveSpendSessionWallet).mockResolvedValue({ status: "ok", wallet: WALLET, surface: "learn" });
  vi.mocked(isCosmeticSalesEnabled).mockReturnValue(true);
  vi.mocked(isLocalCosmeticPreview).mockReturnValue(false);
});
afterEach(() => vi.unstubAllEnvs());

describe("cosmetic mutation API contracts", () => {
  it("passes expected price/version and a hashed authenticated identity to the atomic purchase RPC", async () => {
    const { db, rpc } = dbMock();
    const response = await purchaseRoute(request({ ...PURCHASE, wallet: `0x${"2".repeat(40)}`, proBypass: true }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(resolveSpendSessionWallet).toHaveBeenCalledWith(db, FIXTURE_SESSION, expect.any(Number));
    expect(hashSessionToken).toHaveBeenCalledWith(FIXTURE_SESSION);
    expect(rpc).toHaveBeenCalledExactlyOnceWith("purchase_board_cosmetic", {
      p_token_hash: createHash("sha256").update(FIXTURE_SESSION).digest("hex"),
      p_product_id: "celestial-board", p_expected_price: 15, p_expected_version: 1, p_idempotency_key: "request-1",
    });
    expect(await response.json()).toEqual({ productId: "celestial-board", owned: true, duplicate: false, ledgerId: 7, balance: 5 });
  });

  it("does not invoke purchase when commercial sales are disabled", async () => {
    const { rpc } = dbMock();
    vi.mocked(isCosmeticSalesEnabled).mockReturnValue(false);
    const response = await purchaseRoute(request());
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "sales_disabled" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("continues permitting equip/free restoration while sales are disabled", async () => {
    const { rpc } = dbMock();
    vi.mocked(isCosmeticSalesEnabled).mockReturnValue(false);
    rpc.mockResolvedValue({ data: { equippedProductId: null }, error: null });
    const response = await equipRoute(request({ productId: null }));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("equip_board_cosmetic", {
      p_token_hash: expect.any(String), p_product_id: null,
    });
  });

  it("requires a session even when the legacy spend session flag is off", async () => {
    const { rpc } = dbMock();
    vi.stubEnv("PEONES_SPEND_REQUIRE_SESSION", "false");
    vi.mocked(readSpendBearerToken).mockReturnValue(null);
    const response = await purchaseRoute(request());
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "invalid_session" });
    expect(resolveSpendSessionWallet).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(["no_token", "not_found", "unsigned", "revoked", "expired"] as const)("rejects session outcome %s", async (reason) => {
    const { rpc } = dbMock();
    vi.mocked(resolveSpendSessionWallet).mockResolvedValue({ status: "invalid", reason });
    const response = await purchaseRoute(request());
    expect(response.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("fails closed when the session store is unavailable", async () => {
    const { rpc } = dbMock();
    vi.mocked(resolveSpendSessionWallet).mockResolvedValue({ status: "unavailable" });
    expect((await purchaseRoute(request())).status).toBe(503);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    null, [], { ...PURCHASE, productId: null }, { ...PURCHASE, productId: "../board" },
    { ...PURCHASE, productId: "-board" }, { ...PURCHASE, expectedPrice: 0 },
    { ...PURCHASE, expectedPrice: 1.1 }, { ...PURCHASE, expectedPrice: 1000001 },
    { ...PURCHASE, expectedPrice: "15" }, { ...PURCHASE, expectedVersion: 2147483648 },
    { ...PURCHASE, expectedVersion: 0 }, { ...PURCHASE, idempotencyKey: "" },
    { ...PURCHASE, idempotencyKey: "invalid/key" }, { ...PURCHASE, idempotencyKey: "a".repeat(161) },
  ])("rejects malformed purchase input %# before any RPC", async (body) => {
    const { rpc } = dbMock();
    const response = await purchaseRoute(request(body));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_input" });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects invalid JSON and oversized bodies", async () => {
    const { rpc } = dbMock();
    const malformed = new Request("http://localhost/api/cosmetics/purchase", { method: "POST", body: "{" });
    expect((await purchaseRoute(malformed)).status).toBe(400);
    expect((await purchaseRoute(request({ ...PURCHASE, extra: "x".repeat(2049) }))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ["invalid_session", 401], ["invalid_input", 400], ["product_unavailable", 409],
    ["price_changed", 409], ["insufficient_balance", 409], ["idempotency_conflict", 409], ["not_owned", 403],
    ["purchase_state_invalid", 503], ["unrecognized_database_error", 503],
  ])("maps database outcome %s to HTTP %s without private details", async (message, status) => {
    const { rpc } = dbMock();
    rpc.mockResolvedValue({ data: null, error: { message } });
    const response = await purchaseRoute(request());
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: status === 503 ? "unavailable" : message });
  });

  it("returns a replayed receipt without issuing extra database writes", async () => {
    const { rpc, from } = dbMock();
    rpc.mockResolvedValue({ data: { productId: "celestial-board", owned: true, duplicate: true, ledgerId: 7, balance: 5 }, error: null });
    const response = await purchaseRoute(request());
    expect((await response.json()).duplicate).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(from).not.toHaveBeenCalled();
  });

  it("treats an empty or malformed RPC result as unavailable", async () => {
    const { rpc } = dbMock();
    for (const data of [null, [], "invalid"]) {
      rpc.mockResolvedValue({ data, error: null });
      const response = await purchaseRoute(request());
      expect(response.status).toBe(503);
    }
  });

  it("rejects origin and rate-limit failures before accessing a session", async () => {
    const { rpc } = dbMock();
    vi.mocked(enforceOrigin).mockImplementationOnce(() => { throw new Error("blocked"); });
    expect((await purchaseRoute(request())).status).toBe(403);
    vi.mocked(checkRateLimit).mockResolvedValueOnce({ allowed: false, outcome: "limited", resetAt: null });
    expect((await purchaseRoute(request())).status).toBe(429);
    vi.mocked(checkRateLimit).mockResolvedValueOnce({ allowed: false, outcome: "redis_error", resetAt: null });
    expect((await purchaseRoute(request())).status).toBe(503);
    expect(rpc).not.toHaveBeenCalled();
    expect(checkRateLimit).toHaveBeenCalledWith(expect.objectContaining({ route: "cosmetics-write", policy: "fail-closed" }));
  });

  it("maps thrown network errors to a bounded unavailable response", async () => {
    const { rpc } = dbMock();
    rpc.mockRejectedValue(new Error("network failed"));
    const response = await purchaseRoute(request());
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });
});

describe("cosmetic catalog and state API contracts", () => {
  it("only exposes published supported boards outside local development preview", async () => {
    dbMock({ cosmetic_products: { data: [PRODUCT, { ...PRODUCT, id: "draft", assets_ready: false },
      { ...PRODUCT, id: "retired", enabled: false }, { ...PRODUCT, id: "other-kind", category: "sticker" },
      { ...PRODUCT, id: "unknown-art", asset_key: "unreviewed" }], error: null } });
    const response = await catalogRoute(request(undefined, "GET", "catalog"));
    expect(response.status).toBe(200);
    expect((await response.json()).products.map((p: { id: string }) => p.id)).toEqual(["celestial-board"]);
    expect(readSpendBearerToken).not.toHaveBeenCalled();
  });

  it("exposes the unpublished pilot for explicitly local preview only", async () => {
    dbMock({ cosmetic_products: { data: [{ ...PRODUCT, assets_ready: false, enabled: false }], error: null } });
    vi.mocked(isLocalCosmeticPreview).mockReturnValue(true);
    vi.mocked(isCosmeticSalesEnabled).mockReturnValue(false);
    const response = await catalogRoute(request(undefined, "GET", "catalog"));
    expect(await response.json()).toEqual({ products: [expect.objectContaining({ assetsReady: false })], salesEnabled: false });
  });

  it("preserves retired owned products and a valid equipped selection across device reads", async () => {
    const { queries } = dbMock({ cosmetic_products: { data: [{ ...PRODUCT, enabled: false }], error: null } });
    const response = await stateRoute(request(undefined, "GET", "state"));
    expect(await response.json()).toEqual({ products: [expect.objectContaining({ id: "celestial-board" })],
      ownedProductIds: ["celestial-board"], equippedProductId: "celestial-board", balance: 5 });
    for (const query of queries.filter((q) => q.table !== "cosmetic_products")) expect(query.eq).toHaveBeenCalledWith("wallet", WALLET);
    expect(queries.find((q) => q.table === "cosmetic_products")?.in).toHaveBeenCalledWith("id", ["celestial-board"]);
  });

  it("never equips a preference absent from authenticated ownership", async () => {
    dbMock({ cosmetic_preferences: { data: { board_product_id: "unowned-board" }, error: null } });
    expect((await (await stateRoute(request(undefined, "GET", "state"))).json()).equippedProductId).toBeNull();
  });

  it("does not expose unpublished owned asset mappings as production art", async () => {
    dbMock({ cosmetic_products: { data: [{ ...PRODUCT, assets_ready: false }], error: null } });
    expect((await (await stateRoute(request(undefined, "GET", "state"))).json()).products).toEqual([]);
  });

  it.each(["cosmetic_ownership", "cosmetic_preferences", "peones_balances", "cosmetic_products"])("degrades safely when %s is unavailable", async (table) => {
    dbMock({ [table]: { data: null, error: { message: "unavailable" } } });
    const response = await stateRoute(request(undefined, "GET", "state"));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "unavailable" });
  });

  it("handles unavailable catalog and missing database without breaking other services", async () => {
    dbMock({ cosmetic_products: { data: null, error: { message: "unavailable" } } });
    expect((await catalogRoute(request(undefined, "GET", "catalog"))).status).toBe(503);
    vi.mocked(getSupabaseServer).mockReturnValue(null);
    expect((await catalogRoute(request(undefined, "GET", "catalog"))).status).toBe(503);
    expect((await purchaseRoute(request())).status).toBe(503);
  });

  it("disables local placeholder previews in production and hosted preview even if configured", async () => {
    const flags = await vi.importActual<typeof import("../flags")>("../flags");
    vi.stubEnv("NEXT_PUBLIC_COSMETIC_LOCAL_PREVIEW", "true");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "");
    expect(flags.isLocalCosmeticPreview()).toBe(false);
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "preview");
    expect(flags.isLocalCosmeticPreview()).toBe(false);
    vi.stubEnv("NEXT_PUBLIC_VERCEL_ENV", "");
    expect(flags.isLocalCosmeticPreview()).toBe(true);
  });
});
