"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { GameBoard } from "@/lib/game/game-board";
import { ThemeAssetPicture } from "@/components/themes/theme-asset-picture";
import { GetPeonesSheet } from "@/components/payments/get-peones-sheet";
import { getBoardAssets } from "@/lib/cosmetics/board-assets";
import { useCosmetics } from "@/lib/cosmetics/cosmetics-context";
import { isCosmeticShopEnabled, isLocalCosmeticPreview } from "@/lib/cosmetics/flags";

/** Commercial entry point. The provider also resolves equipped boards when sales are paused. */
export function CosmeticShopSection() {
  if (!isCosmeticShopEnabled()) return null;
  return <CosmeticShopSectionInner />;
}

function CosmeticShopSectionInner() {
  const t = useTranslations("COSMETIC_SHOP_COPY");
  const cosmetics = useCosmetics();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const busy = pending || cosmetics.busy;

  async function act(action: () => Promise<unknown>) {
    // React state alone does not guard two clicks delivered in the same tick.
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    try {
      await action();
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  const errorCopy = cosmetics.error === "insufficient_balance"
    ? t("insufficient")
    : cosmetics.error === "price_changed" || cosmetics.error === "version_changed"
      ? t("priceChanged")
      : cosmetics.error === "session_required" || cosmetics.error === "no_wallet"
        ? t("sessionRequired")
        : cosmetics.error === "signature_rejected"
          ? t("signatureRejected")
          : t("error");

  return (
    <section aria-label={t("title")} className="w-full rounded-2xl border border-amber-900/20 bg-amber-50/90 p-4 text-left text-amber-950" data-testid="cosmetic-shop-section">
      <h2 className="text-lg font-extrabold">{t("title")}</h2>
      <p className="mb-3 text-sm opacity-80">{t("description")}</p>
      {cosmetics.status === "loading" ? <p role="status">{t("loading")}</p> : null}
      {cosmetics.status === "unavailable" ? (
        <div className="space-y-2">
          <p role="status" className="text-sm">{t("unavailable")}</p>
          <button type="button" className="candy-tray-pill" disabled={busy} onClick={() => void act(cosmetics.refresh)}>{t("retry")}</button>
        </div>
      ) : null}
      {cosmetics.status === "ready" && !cosmetics.authenticated ? (
        <button type="button" className="candy-tray-pill mb-3" disabled={busy} onClick={() => void act(cosmetics.authenticate)}>{t("loadBoards")}</button>
      ) : null}
      {cosmetics.balance !== null ? <p className="mb-3 text-sm" aria-live="polite">{t("balance", { balance: cosmetics.balance })}</p> : null}
      {!cosmetics.salesEnabled ? <p className="mb-3 text-sm">{t("salesPaused")}</p> : null}
      {cosmetics.error ? <p role="alert" className="mb-3 text-sm text-red-900">{errorCopy}</p> : null}
      {cosmetics.products.map((product) => {
        const owned = cosmetics.ownedProductIds.includes(product.id);
        const equipped = cosmetics.equippedProductId === product.id;
        const preview = previewId === product.id;
        const insufficient = cosmetics.balance !== null && cosmetics.balance < product.pricePeones;
        const assets = getBoardAssets(product.assetKey, { developmentPreview: isLocalCosmeticPreview() });
        if (!assets) return null;
        return (
          <article key={product.id} className="mb-3 rounded-xl border border-amber-900/20 bg-white/60 p-3" data-testid={`cosmetic-${product.id}`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-extrabold">{product.name}</h3>
              <span className="text-sm font-bold" aria-live="polite">{equipped ? t("equipped") : owned ? t("owned") : t("price", { price: product.pricePeones })}</span>
            </div>
            <p className="my-2 text-xs opacity-80">{t("permanent")}</p>
            {isLocalCosmeticPreview() || !product.assetsReady ? <p className="mb-2 text-xs font-bold">{t("placeholder")}{!product.assetsReady ? ` · ${t("notForSale")}` : ""}</p> : null}
            <button type="button" className="candy-tray-pill" aria-expanded={preview} aria-controls={`preview-${product.id}`} onClick={() => setPreviewId(preview ? null : product.id)}>
              {preview ? t("hidePreview") : t("preview")}
            </button>
            {preview ? (
              <div id={`preview-${product.id}`} role="group" aria-label={t("previewLabel", { name: product.name })} className="mt-3 space-y-3">
                <GameBoard boardAssets={assets} maxWidth="100%" renderCell={(_file, _rank, square) => square === "e4" ? <ThemeAssetPicture slot="board.piece.white.rook" alt="" className="h-full w-full object-contain" /> : null} />
                {!owned ? (
                  <>
                    {cosmetics.balance === null ? <p className="text-xs">{t("unavailableBalance")}</p> : null}
                    <button type="button" className="candy-tray-pill w-full" disabled={busy || !product.assetsReady || !cosmetics.salesEnabled} onClick={() => {
                      if (insufficient) { setTopUpOpen(true); return; }
                      void act(() => cosmetics.purchase(product));
                    }}>
                      {busy ? t("busy") : insufficient ? t("getPeones") : t("buy", { price: product.pricePeones })}
                    </button>
                    {insufficient ? <p className="text-xs">{t("insufficient")}</p> : null}
                  </>
                ) : (
                  <button type="button" className="candy-tray-pill w-full" disabled={busy || equipped} onClick={() => void act(() => cosmetics.equip(product.id))}>{busy ? t("busy") : equipped ? t("equipped") : t("equip")}</button>
                )}
              </div>
            ) : null}
          </article>
        );
      })}
      {cosmetics.authenticated ? (
        <button type="button" className="candy-tray-pill mt-1" disabled={busy || cosmetics.equippedProductId === null} onClick={() => void act(() => cosmetics.equip(null))}>
          {cosmetics.equippedProductId === null ? t("restored") : t("restore")}
        </button>
      ) : null}
      {cosmetics.error === "insufficient_balance" ? <button type="button" className="candy-tray-pill mt-2" onClick={() => setTopUpOpen(true)}>{t("getPeones")}</button> : null}
      {topUpOpen ? <GetPeonesSheet open onOpenChange={setTopUpOpen} onSuccess={() => { setTopUpOpen(false); void cosmetics.refresh(); }} scrimZClassName="z-[90]" /> : null}
    </section>
  );
}
