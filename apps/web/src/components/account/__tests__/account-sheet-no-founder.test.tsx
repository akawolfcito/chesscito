import { afterEach, describe, it, expect, vi } from "vitest";
import { renderWithIntl as render, screen } from "@/test-utils/render-with-intl";

import { AccountSheet } from "../account-sheet";

vi.mock("wagmi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("wagmi")>()),
  useAccount: () => ({ address: undefined }),
}));
vi.mock("@/hooks/use-minipay", () => ({
  useMiniPay: () => ({ hasProvider: true, isMiniPay: false, isReady: true }),
}));
vi.mock("@/lib/shop/use-shields-count", () => ({ useShieldsCount: () => 0 }));
vi.mock("@/components/peones/chesito-card", () => ({ ChesitoCard: () => null }));

/** Founder Badge was retired (spec 2026-12-08): no env value may bring the row back. */
describe("AccountSheet — Founder Badge is retired", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each(["play", "learn"])("renders no Founder row in %s mode, even with the old flag on", (mode) => {
    vi.stubEnv("NEXT_PUBLIC_CHESSCITO_MODE", mode);
    vi.stubEnv("NEXT_PUBLIC_FOUNDER_BADGE_ENABLED", "true");
    render(
      <AccountSheet
        open
        onOpenChange={() => {}}
        walletAddress="0xC7E2000000000000000000000000000000000DE69"
        walletShort="0xC7E2...DE69"
        chainId={42220}
        proActive={false}
        proExpiresAt={null}
        coachCredits={0}
        onManagePro={() => {}}
        onOpenCoach={() => {}}
        onOpenShieldsHelp={() => {}}
        onDisconnect={() => {}}
      />,
    );

    expect(screen.queryByText(/founder/i)).not.toBeInTheDocument();
  });
});
