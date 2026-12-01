import { NextResponse } from "next/server";
import { getSupabaseServer } from "@/lib/supabase/server";
import { enforceOrigin, getRequestIp } from "@/lib/server/demo-signing";
import { checkRateLimit } from "@/lib/server/rate-limit";
import { readSpendBearerToken, resolveSpendSessionWallet } from "@/lib/scores/spend-session-guard";
import { hashSessionToken } from "@/lib/server/score-session-store";
import { isCosmeticSalesEnabled, isLocalCosmeticPreview } from "./flags";
import type { CosmeticProduct } from "./types";

const headers = { "Cache-Control": "private, no-store" };
export function cosmeticJson(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers });
}

export async function cosmeticGuard(req: Request, write: boolean) {
  try { enforceOrigin(req); } catch { return cosmeticJson({ error: "origin_blocked" }, 403); }
  const limit = await checkRateLimit({
    identifier: getRequestIp(req), route: write ? "cosmetics-write" : "cosmetics-read",
    policy: write ? "fail-closed" : "fail-open",
  });
  if (!limit.allowed) return cosmeticJson({ error: limit.outcome === "limited" ? "rate_limited" : "unavailable" }, limit.outcome === "limited" ? 429 : 503);
  return null;
}

export async function cosmeticIdentity(req: Request) {
  const db = getSupabaseServer({ freshReads: true });
  if (!db) return { response: cosmeticJson({ error: "unavailable" }, 503) } as const;
  const token = readSpendBearerToken(req);
  if (!token) return { response: cosmeticJson({ error: "invalid_session" }, 401) } as const;
  const session = await resolveSpendSessionWallet(db, token, Date.now());
  if (session.status !== "ok") return {
    response: cosmeticJson({ error: session.status === "unavailable" ? "unavailable" : "invalid_session" }, session.status === "unavailable" ? 503 : 401),
  } as const;
  return { db, wallet: session.wallet, tokenHash: hashSessionToken(token) } as const;
}

type ProductRow = { id: string; name: string; category: string; price_peones: number; version: number; asset_key: string; assets_ready: boolean; enabled: boolean };
export const PRODUCT_COLUMNS = "id,name,category,price_peones,version,asset_key,assets_ready,enabled";
export function publicProduct(row: ProductRow): CosmeticProduct | null {
  // This rollout understands one reviewed renderer and one asset family only.
  if (row.category !== "board" || row.asset_key !== "celestial-board" ||
      !Number.isSafeInteger(row.price_peones) || row.price_peones <= 0 ||
      !Number.isSafeInteger(row.version) || row.version <= 0) return null;
  return { id: row.id, name: row.name, category: "board", pricePeones: row.price_peones,
    version: row.version, assetKey: row.asset_key, assetsReady: row.assets_ready };
}

export async function readCosmeticCatalog() {
  const db = getSupabaseServer({ freshReads: true });
  if (!db) return cosmeticJson({ error: "unavailable" }, 503);
  const { data, error } = await db.from("cosmetic_products").select(PRODUCT_COLUMNS).order("id");
  if (error) return cosmeticJson({ error: "unavailable" }, 503);
  const local = isLocalCosmeticPreview();
  const products = (data ?? []).filter((r: ProductRow) => local || (r.enabled && r.assets_ready))
    .map(publicProduct).filter(Boolean);
  return cosmeticJson({ products, salesEnabled: isCosmeticSalesEnabled() });
}

export async function readCosmeticState(req: Request) {
  const identity = await cosmeticIdentity(req);
  if (identity.response) return identity.response;
  const { db, wallet } = identity;
  const [ownership, preference, balance] = await Promise.all([
    db.from("cosmetic_ownership").select("product_id").eq("wallet", wallet),
    db.from("cosmetic_preferences").select("board_product_id").eq("wallet", wallet).maybeSingle(),
    db.from("peones_balances").select("balance").eq("wallet", wallet).maybeSingle(),
  ]);
  if (ownership.error || preference.error || balance.error) return cosmeticJson({ error: "unavailable" }, 503);
  const ownedProductIds = (ownership.data ?? []).map((r: { product_id: string }) => r.product_id);
  // Retired products remain resolvable for their owners.
  const owned = ownedProductIds.length ? await db.from("cosmetic_products").select(PRODUCT_COLUMNS).in("id", ownedProductIds) : { data: [], error: null };
  if (owned.error) return cosmeticJson({ error: "unavailable" }, 503);
  const products = (owned.data ?? []).filter((r: ProductRow) => r.assets_ready).map(publicProduct).filter(Boolean);
  const equippedProductId = preference.data?.board_product_id ?? null;
  return cosmeticJson({ products, ownedProductIds, equippedProductId: ownedProductIds.includes(equippedProductId) ? equippedProductId : null,
    balance: Number(balance.data?.balance ?? 0) });
}

export async function mutateCosmetic(req: Request, purchase: boolean) {
  const guard = await cosmeticGuard(req, true);
  if (guard) return guard;
  if (purchase && !isCosmeticSalesEnabled()) return cosmeticJson({ error: "sales_disabled" }, 403);
  if (Number(req.headers.get("content-length")) > 2048) return cosmeticJson({ error: "invalid_input" }, 400);
  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 2048) return cosmeticJson({ error: "invalid_input" }, 400);
    const value = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid");
    body = value;
  } catch { return cosmeticJson({ error: "invalid_input" }, 400); }
  const productId = body.productId;
  if (!(typeof productId === "string" && /^[a-z0-9][a-z0-9-]{0,79}$/.test(productId)) && !(productId === null && !purchase)) return cosmeticJson({ error: "invalid_input" }, 400);
  if (purchase && (!Number.isSafeInteger(body.expectedPrice) || Number(body.expectedPrice) <= 0 || Number(body.expectedPrice) > 1000000 ||
    !Number.isSafeInteger(body.expectedVersion) || Number(body.expectedVersion) <= 0 || Number(body.expectedVersion) > 2147483647 ||
    typeof body.idempotencyKey !== "string" || !/^[A-Za-z0-9:_-]{1,160}$/.test(body.idempotencyKey))) return cosmeticJson({ error: "invalid_input" }, 400);
  const identity = await cosmeticIdentity(req);
  if (identity.response) return identity.response;
  const { data, error } = await identity.db.rpc(purchase ? "purchase_board_cosmetic" : "equip_board_cosmetic", {
    p_token_hash: identity.tokenHash, p_product_id: productId,
    ...(purchase ? { p_expected_price: body.expectedPrice, p_expected_version: body.expectedVersion, p_idempotency_key: body.idempotencyKey } : {}),
  });
  if (error) {
    const errors: Record<string, number> = { invalid_session: 401, invalid_input: 400, product_unavailable: 409,
      price_changed: 409, insufficient_balance: 409, idempotency_conflict: 409, not_owned: 403 };
    const name = Object.keys(errors).find((key) => error.message === key);
    return cosmeticJson({ error: name ?? "unavailable" }, name ? errors[name] : 503);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return cosmeticJson({ error: "unavailable" }, 503);
  return cosmeticJson(data);
}
