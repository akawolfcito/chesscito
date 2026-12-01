import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { COSMETIC_SHOP_COPY } from "@/lib/content/cosmetics-copy";
import { SeasonPassSheet } from "@/components/payments/season-pass-sheet";

const flags = vi.hoisted(() => ({ learn: true, cosmetic: true, pass: false }));
vi.mock("@/lib/feature-flags", () => ({
  get CHESSCITO_LITE_MODE() { return flags.learn; },
  isSeasonPassSalesEnabled: () => flags.pass,
}));
vi.mock("@/lib/cosmetics/flags", () => ({ isCosmeticShopEnabled: () => flags.cosmetic }));
vi.mock("@/components/cosmetics/cosmetic-shop-section", () => ({ CosmeticShopSection: () => <section aria-label="Board styles">Celestial Board</section> }));
vi.mock("@/components/arena/victory-popup-shell", () => ({
  VictoryPopupShell: ({ children, ariaLabel }: { children: React.ReactNode; ariaLabel: string }) => <div role="dialog" aria-label={ariaLabel}>{children}</div>,
}));

function show(open = true) {
  return render(<NextIntlClientProvider locale="en" messages={{ COSMETIC_SHOP_COPY }}><SeasonPassSheet open={open} onOpenChange={() => {}} /></NextIntlClientProvider>);
}

beforeEach(() => { flags.learn = true; flags.cosmetic = true; flags.pass = false; });

describe("Learn cosmetic shop entry", () => {
  it("opens boards while Season Pass sales remain paused", () => {
    show();
    expect(screen.getByRole("dialog", { name: "Shop" })).toBeInTheDocument();
    expect(screen.getByText("Celestial Board")).toBeInTheDocument();
    expect(screen.queryByTestId("season-pass-sheet")).not.toBeInTheDocument();
  });
  it("does not mount a closed shop", () => {
    const { container } = show(false);
    expect(container).toBeEmptyDOMElement();
  });
  it("preserves the paused pass result when cosmetics are disabled", () => {
    flags.cosmetic = false;
    const { container } = show();
    expect(container).toBeEmptyDOMElement();
  });
  it("does not make the Learn offer appear in Play or Full", () => {
    flags.learn = false;
    const { container } = show();
    expect(container).toBeEmptyDOMElement();
  });
});
