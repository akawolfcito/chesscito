import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { COSMETIC_SHOP_COPY, COSMETIC_SHOP_COPY_ES } from "@/lib/content/cosmetics-copy";
import { CosmeticShopSection } from "../cosmetic-shop-section";

const mocks = vi.hoisted(() => ({
  enabled: true,
  state: {} as Record<string, any>,
  purchase: vi.fn(),
  equip: vi.fn(),
  authenticate: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/cosmetics/flags", () => ({
  isCosmeticShopEnabled: () => mocks.enabled,
  isLocalCosmeticPreview: () => true,
}));
vi.mock("@/lib/cosmetics/cosmetics-context", () => ({ useCosmetics: () => mocks.state }));
vi.mock("@/lib/cosmetics/board-assets", () => ({ getBoardAssets: () => ({ frame: "/local/frame", light: "/local/light", dark: "/local/dark" }) }));
vi.mock("@/lib/game/game-board", () => ({ GameBoard: () => <div role="grid" aria-label="Chess board" /> }));
vi.mock("@/components/themes/theme-asset-picture", () => ({ ThemeAssetPicture: () => null }));
vi.mock("@/components/payments/get-peones-sheet", () => ({
  GetPeonesSheet: ({ onSuccess }: { onSuccess: () => void }) => <div role="dialog" aria-label="Get Peones"><button onClick={onSuccess}>Complete test top up</button></div>,
}));

const product = { id: "celestial-board", name: "Celestial Board", category: "board", pricePeones: 15, version: 1, assetKey: "celestial-board", assetsReady: true };
function show(locale: "en" | "es" = "en") {
  return render(<NextIntlClientProvider locale={locale} messages={{ COSMETIC_SHOP_COPY: locale === "es" ? COSMETIC_SHOP_COPY_ES : COSMETIC_SHOP_COPY }}><CosmeticShopSection /></NextIntlClientProvider>);
}
function preview() { fireEvent.click(screen.getByRole("button", { name: "Preview" })); }

beforeEach(() => {
  vi.clearAllMocks();
  mocks.enabled = true;
  mocks.purchase.mockResolvedValue(true);
  mocks.equip.mockResolvedValue(true);
  mocks.authenticate.mockResolvedValue(undefined);
  mocks.refresh.mockResolvedValue(undefined);
  mocks.state = {
    products: [product], ownedProductIds: [], equippedProductId: null,
    status: "ready", busy: false, error: null, authenticated: true, balance: 20, salesEnabled: true,
    purchase: mocks.purchase, equip: mocks.equip, authenticate: mocks.authenticate, refresh: mocks.refresh,
  };
});

describe("CosmeticShopSection", () => {
  it("is hidden when the commercial flag is off", () => {
    mocks.enabled = false;
    const { container } = show();
    expect(container).toBeEmptyDOMElement();
  });

  it("requires preview before showing the purchase action and uses the configured price", async () => {
    mocks.state.products = [{ ...product, pricePeones: 19 }];
    show();
    expect(screen.queryByRole("button", { name: "Buy for 19 Peones" })).not.toBeInTheDocument();
    preview();
    expect(screen.getByRole("grid")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Buy for 19 Peones" }));
    await waitFor(() => expect(mocks.purchase).toHaveBeenCalledWith(mocks.state.products[0]));
    expect(mocks.equip).not.toHaveBeenCalled();
  });

  it("does not purchase or equip when preview opens and closes", () => {
    show(); preview();
    fireEvent.click(screen.getByRole("button", { name: "Close preview" }));
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    expect(mocks.purchase).not.toHaveBeenCalled();
    expect(mocks.equip).not.toHaveBeenCalled();
  });

  it("locks repeated clicks while purchase is in flight", async () => {
    let complete!: (value: boolean) => void;
    mocks.purchase.mockImplementation(() => new Promise<boolean>((resolve) => { complete = resolve; }));
    show(); preview();
    const buy = screen.getByRole("button", { name: "Buy for 15 Peones" });
    fireEvent.click(buy); fireEvent.click(buy);
    expect(mocks.purchase).toHaveBeenCalledTimes(1);
    await act(async () => { complete(true); });
  });

  it("renders permanent ownership and equips without another purchase", async () => {
    mocks.state.ownedProductIds = [product.id];
    show(); preview();
    expect(screen.getByText("Owned")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Buy for/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Equip" }));
    await waitFor(() => expect(mocks.equip).toHaveBeenCalledWith(product.id));
    expect(mocks.purchase).not.toHaveBeenCalled();
  });

  it("shows equipped state and restores the free board", async () => {
    mocks.state.ownedProductIds = [product.id];
    mocks.state.equippedProductId = product.id;
    show(); preview();
    expect(screen.getByRole("button", { name: "Equipped" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Use free board" }));
    await waitFor(() => expect(mocks.equip).toHaveBeenCalledWith(null));
  });

  it("offers the existing Get Peones flow on insufficient balance, without purchasing", async () => {
    mocks.state.balance = 2;
    show(); preview();
    fireEvent.click(screen.getByRole("button", { name: "Get Peones" }));
    expect(screen.getByRole("dialog", { name: "Get Peones" })).toBeInTheDocument();
    expect(mocks.purchase).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Complete test top up" }));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
  });

  it("requires an explicit action to authenticate on a new device", async () => {
    mocks.state.authenticated = false;
    mocks.state.balance = null;
    show();
    expect(mocks.authenticate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Load my boards" }));
    await waitFor(() => expect(mocks.authenticate).toHaveBeenCalledOnce());
  });

  it("disables buying temporary art", () => {
    mocks.state.products = [{ ...product, assetsReady: false }];
    show(); preview();
    expect(screen.getByText(/Local preview artwork/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buy for 15 Peones" })).toBeDisabled();
  });

  it("retains equipment controls while purchases are paused", async () => {
    mocks.state.salesEnabled = false;
    mocks.state.ownedProductIds = [product.id];
    show(); preview();
    expect(screen.getByText("Purchases are currently paused.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Equip" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Equip" }));
    await waitFor(() => expect(mocks.equip).toHaveBeenCalledWith(product.id));
  });

  it("degrades gracefully when the catalog is unavailable", async () => {
    mocks.state.status = "unavailable";
    mocks.state.products = [];
    show();
    expect(screen.getByRole("status")).toHaveTextContent("You can keep playing");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce());
  });

  it("uses the existing internationalization provider", () => {
    show("es");
    expect(screen.getByRole("heading", { name: "Estilos de tablero" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Vista previa" })).toBeInTheDocument();
  });
});
