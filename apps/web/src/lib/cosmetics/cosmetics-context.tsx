"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAccount, useSignMessage } from "wagmi";
import { ensureScoreSession, peekUsableScoreSession, clearScoreSession, type ScoreSession } from "@/lib/scores/session-client";
import { resolveDeploymentSurface } from "@/lib/scores/deployment-surface";
import { dispatchPeonesChange, subscribeToPeonesChanges } from "@/lib/peones/peones-events";
import { BoardCosmeticProvider } from "./board-provider";
import { getBoardAssets } from "./board-assets";
import { isCosmeticShopEnabled, isLocalCosmeticPreview } from "./flags";
import type { CosmeticProduct, CosmeticState } from "./types";

export type ContextValue = CosmeticState & {
  status: "loading" | "ready" | "unavailable";
  balance: number | null;
  authenticated: boolean;
  salesEnabled: boolean;
  busy: boolean;
  error: string | null;
  refresh(): Promise<void>;
  authenticate(): Promise<void>;
  purchase(product: CosmeticProduct): Promise<boolean>;
  equip(productId: string | null): Promise<boolean>;
};
const empty: ContextValue = {
  products: [], ownedProductIds: [], equippedProductId: null, status: "ready", balance: null,
  authenticated: false, salesEnabled: false, busy: false, error: null,
  refresh: async () => {}, authenticate: async () => {}, purchase: async () => false, equip: async () => false,
};
export const CosmeticsContext = createContext<ContextValue>(empty);
export const useCosmetics = () => useContext(CosmeticsContext);

/** Feature-off builds do not mount wallet hooks or issue cosmetic requests. */
export function CosmeticsProvider({ children }: { children: ReactNode }) {
  if (!isCosmeticShopEnabled()) return <>{children}</>;
  return <EnabledCosmeticsProvider>{children}</EnabledCosmeticsProvider>;
}

function EnabledCosmeticsProvider({ children }: { children: ReactNode }) {
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const wallet = address?.toLowerCase() ?? null;
  const currentWallet = useRef(wallet);
  currentWallet.current = wallet;
  const [snapshot, setSnapshot] = useState<ContextValue>(empty);
  const [snapshotWallet, setSnapshotWallet] = useState(wallet);
  const generation = useRef(0);
  const inFlight = useRef(false);
  // Preserve the key across network uncertainty; changing the confirmed quote changes the key.
  const purchaseKeys = useRef(new Map<string, string>());
  const surface = resolveDeploymentSurface();

  const load = useCallback(async (session?: ScoreSession | null) => {
    // Old mutation responses must not invalidate a newer wallet's load epoch.
    if (currentWallet.current !== wallet) return;
    const sequence = ++generation.current;
    const owner = wallet;
    const usable = session ?? (owner ? peekUsableScoreSession(owner, surface) : null);
    const catalogPromise = fetch("/api/cosmetics/catalog", { cache: "no-store" }).catch(() => null);
    const statePromise = usable ? fetch("/api/cosmetics/state", {
      headers: { Authorization: `Bearer ${usable.token}` }, cache: "no-store",
    }).catch(() => null) : null;
    const [catalogResponse, stateResponse] = await Promise.all([catalogPromise, statePromise]);
    if (currentWallet.current !== owner || generation.current !== sequence) return;
    const catalog = catalogResponse?.ok ? await catalogResponse.json() : null;
    const state = stateResponse?.ok ? await stateResponse.json() : null;
    if (stateResponse?.status === 401) clearScoreSession();
    if (currentWallet.current !== owner || generation.current !== sequence) return;
    // A catalog outage cannot discard an owned board resolved from authenticated state.
    const products = new Map<string, CosmeticProduct>();
    for (const product of [...(catalog?.products ?? []), ...(state?.products ?? [])]) products.set(product.id, product);
    setSnapshotWallet(owner);
    setSnapshot((previous) => {
      const retain = previous.authenticated && !state && stateResponse?.status !== 401;
      if (retain) for (const product of previous.products) {
        if (!products.has(product.id)) products.set(product.id, product);
      }
      return { ...previous,
        products: [...products.values()], ownedProductIds: state?.ownedProductIds ?? (retain ? previous.ownedProductIds : []),
        equippedProductId: state ? state.equippedProductId : retain ? previous.equippedProductId : null,
        balance: state?.balance ?? (retain ? previous.balance : null),
        authenticated: !!state || retain, salesEnabled: catalog?.salesEnabled === true,
        status: catalog || state ? "ready" : "unavailable",
      };
    });
  }, [wallet, surface]);

  const refresh = useCallback(async () => {
    try { await load(); }
    catch {
      if (currentWallet.current === wallet) setSnapshot((s) => ({ ...s, status: "unavailable", salesEnabled: false }));
    }
  }, [load, wallet]);

  useEffect(() => {
    generation.current++;
    purchaseKeys.current.clear();
    setSnapshotWallet(wallet);
    setSnapshot({ ...empty, status: "loading" });
    void refresh();
    return () => { generation.current++; };
  }, [wallet, refresh]);

  // Balance events never re-query ownership. No requests originate in move handlers.
  useEffect(() => subscribeToPeonesChanges(() => {
    if (!wallet) return;
    const owner = wallet;
    void fetch(`/api/peones/balance?wallet=${encodeURIComponent(owner)}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const value = await response.json();
        if (currentWallet.current === owner && Number.isSafeInteger(value.balance)) {
          setSnapshot((s) => ({ ...s, balance: value.balance }));
        }
      }).catch(() => {});
  }), [wallet]);

  const run = useCallback(async (action: (session: ScoreSession) => Promise<void>) => {
    if (inFlight.current) return false;
    if (!wallet) { setSnapshot((s) => ({ ...s, error: "no_wallet" })); return false; }
    inFlight.current = true;
    const owner = wallet;
    setSnapshot((s) => ({ ...s, busy: true, error: null }));
    try {
      const result = await ensureScoreSession({ wallet: owner, surface, signMessage: signMessageAsync, promptPolicy: "allow" });
      if (!result.ok) throw new Error(result.error);
      if (currentWallet.current !== owner) return false;
      if (result.session.wallet.toLowerCase() !== owner || result.session.surface !== surface) throw new Error("invalid_session");
      await action(result.session);
      return true;
    } catch (error) {
      if (currentWallet.current === owner) {
        const name = error instanceof Error ? error.message : "unavailable";
        if (name === "invalid_session") clearScoreSession();
        setSnapshot((s) => ({ ...s, error: name }));
      }
      return false;
    } finally {
      inFlight.current = false;
      if (currentWallet.current === owner) setSnapshot((s) => ({ ...s, busy: false }));
    }
  }, [wallet, surface, signMessageAsync]);

  const authenticate = useCallback(async () => { await run(async (session) => { await load(session); }); }, [run, load]);
  const mutate = useCallback(async (path: string, body: unknown, session: ScoreSession) => {
    const response = await fetch(`/api/cosmetics/${path}`, { method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.token}` }, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) {
      if (result.error === "price_changed") await load(session);
      throw new Error(result.error ?? "unavailable");
    }
    return result;
  }, [load]);
  const purchase = useCallback((product: CosmeticProduct) => run(async (session) => {
    const quote = `${wallet}:${product.id}:${product.version}:${product.pricePeones}`;
    let key = purchaseKeys.current.get(quote);
    if (!key) { key = crypto.randomUUID(); purchaseKeys.current.set(quote, key); }
    const receipt = await mutate("purchase", { productId: product.id, expectedPrice: product.pricePeones,
      expectedVersion: product.version, idempotencyKey: key }, session);
    if (currentWallet.current !== wallet) return;
    setSnapshot((s) => ({ ...s, authenticated: true, balance: receipt.balance,
      ownedProductIds: [...new Set([...s.ownedProductIds, product.id])] }));
    // A duplicate purchase on a new device must also hydrate its saved equipment.
    await load(session).catch(() => {});
    dispatchPeonesChange();
  }), [run, wallet, mutate, load]);
  const equip = useCallback((productId: string | null) => run(async (session) => {
    const receipt = await mutate("equip", { productId }, session);
    if (currentWallet.current === wallet) {
      // Authenticate state first if this action was initiated on a fresh device.
      await load(session);
      if (currentWallet.current === wallet) setSnapshot((s) => ({ ...s, equippedProductId: receipt.equippedProductId }));
    }
  }), [run, wallet, mutate, load]);

  const visible = snapshotWallet === wallet ? snapshot : empty;
  const equipped = visible.products.find((p) => p.id === visible.equippedProductId && p.assetsReady && visible.ownedProductIds.includes(p.id));
  const assets = equipped ? getBoardAssets(equipped.assetKey, { developmentPreview: isLocalCosmeticPreview() }) : null;
  return <CosmeticsContext.Provider value={{ ...visible, refresh, authenticate, purchase, equip }}>
    <BoardCosmeticProvider value={assets}>{children}</BoardCosmeticProvider>
  </CosmeticsContext.Provider>;
}
