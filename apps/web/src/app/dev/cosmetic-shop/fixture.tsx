"use client";

import { useRef, useState } from "react";
import { CosmeticsContext, type ContextValue } from "@/lib/cosmetics/cosmetics-context";
import { BoardCosmeticProvider } from "@/lib/cosmetics/board-provider";
import { getBoardAssets } from "@/lib/cosmetics/board-assets";
import { GameBoard } from "@/lib/game/game-board";
import { ShopSheet } from "@/components/exercises/shop-sheet";
import { ThemeCssVariables } from "@/components/themes/theme-css-variables";
import { ThemeAssetPicture } from "@/components/themes/theme-asset-picture";
import type { CosmeticProduct } from "@/lib/cosmetics/types";

export type FixtureScenario = "purchase" | "insufficient" | "unavailable" | "placeholder";
const PRODUCT: CosmeticProduct = { id: "celestial-board", name: "Celestial Board", category: "board", pricePeones: 15, version: 1, assetKey: "celestial-board", assetsReady: true };

/** UI fixture ownership and debits exist only in this component's memory.
 * Database integrity and authentication are tested separately against the real RPCs. */
export function CosmeticShopFixture({ scenario }: { scenario: FixtureScenario }) {
  const [open, setOpen] = useState(false);
  const [owned, setOwned] = useState(false);
  const [equipped, setEquipped] = useState<string | null>(null);
  const [balance, setBalance] = useState(scenario === "insufficient" ? 2 : 30);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [debits, setDebits] = useState(0);
  const lock = useRef(false);
  const product = { ...PRODUCT, assetsReady: scenario !== "placeholder" };
  const state: ContextValue = {
    products: scenario === "unavailable" ? [] : [product],
    ownedProductIds: owned ? [PRODUCT.id] : [], equippedProductId: equipped,
    status: scenario === "unavailable" ? "unavailable" : "ready",
    balance, authenticated: true, salesEnabled: true, busy, error,
    refresh: async () => {}, authenticate: async () => {},
    purchase: async () => {
      if (lock.current || owned) return owned;
      if (balance < PRODUCT.pricePeones) { setError("insufficient_balance"); return false; }
      lock.current = true; setBusy(true);
      // One render turn keeps the pending state visible without network calls.
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      setBalance((value) => value - PRODUCT.pricePeones);
      setDebits((value) => value + 1); setOwned(true);
      setBusy(false); lock.current = false;
      return true;
    },
    equip: async (productId) => {
      if (productId !== null && (!owned || productId !== PRODUCT.id)) { setError("not_owned"); return false; }
      setEquipped(productId); return true;
    },
  };
  return (
    <CosmeticsContext.Provider value={state}>
      <BoardCosmeticProvider value={equipped ? getBoardAssets(PRODUCT.assetKey, { developmentPreview: true }) : null}>
        <ThemeCssVariables />
        <main className="mx-auto min-h-screen w-full max-w-[390px] bg-amber-50 p-4 text-amber-950" data-testid="cosmetic-fixture" data-fixture-debits={debits}>
          <p className="mb-3 rounded-lg bg-amber-200 p-2 text-xs font-bold">Local mocked fixture — no real purchases</p>
          <h1 className="text-2xl font-extrabold">Cosmetic Shop MVP</h1>
          <p className="my-2 text-sm">Current board</p>
          <div data-testid="equipped-board">
            <GameBoard renderCell={(_file, _rank, square) => square === "e4" ? <ThemeAssetPicture slot="board.piece.white.rook" alt="" className="h-full w-full object-contain" /> : null} />
          </div>
          <p className="my-3 font-bold" data-testid="fixture-balance">{balance} Peones</p>
          <button type="button" className="candy-tray-pill" onClick={() => setOpen(true)}>Open Shop</button>
          <ShopSheet open={open} onOpenChange={setOpen} items={[]} onSelectItem={() => {}} showTrigger={false} />
        </main>
      </BoardCosmeticProvider>
    </CosmeticsContext.Provider>
  );
}
