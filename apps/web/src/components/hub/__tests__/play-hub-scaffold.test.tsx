import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl as render } from "@/test-utils/render-with-intl";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PlayHubScaffold } from "../play-hub-scaffold";
import { HUB_LITE_COPY, HUD_COPY, PLAY_HUB_COPY } from "@/lib/content/editorial";

vi.mock("@/components/hub/language-chip", () => ({ LanguageChip: () => null }));
vi.mock("@/components/peones/peones-balance-chip", () => ({
  PeonesBalanceChipView: () => <div data-testid="peones-chip" />,
}));

const props = {
  isWalletConnected: true,
  peones: { kind: "success", balance: 12, dailyEarnedCapped: 0, dailyCap: 10, lastEventAt: null } as const,
  dailySlot: <button data-testid="play-daily">Daily</button>,
  onPeonesRefetch: vi.fn(),
  onConnectTap: vi.fn(),
  onCoachTap: vi.fn(),
  onShopTap: vi.fn(),
  onBadgesTap: vi.fn(),
  onTrophiesTap: vi.fn(),
  onLeadersTap: vi.fn(),
  onArenaPress: vi.fn(),
  onSettingsTap: vi.fn(),
};

describe("PlayHubScaffold", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("keeps the shared HUD and puts the themed Duel button below the edge shortcuts", () => {
    const { container } = render(<PlayHubScaffold {...props} />);
    const hub = screen.getByRole("region", { name: PLAY_HUB_COPY.rootAriaLabel });
    expect(hub).toHaveClass("hub-home-scaffold");
    expect(container.querySelector(".hub-scaffold-hud-top")).toHaveClass("hub-home-hud");
    expect(screen.getByAltText("Chesscito")).toBeInTheDocument();
    expect(screen.getByTestId("play-daily")).toBeInTheDocument();
    const shortcuts = screen.getByRole("navigation", { name: PLAY_HUB_COPY.actionsAriaLabel });
    const duel = screen.getByTestId("play-chess-cta");
    expect(shortcuts.compareDocumentPosition(duel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(duel.querySelector("img")).toHaveAttribute("src", "/art/play-hub-scene/play.png");
  });

  it("opens only the existing Play destinations from the edge shortcuts", async () => {
    render(<PlayHubScaffold {...props} />);
    const shortcuts = within(screen.getByRole("navigation", { name: PLAY_HUB_COPY.actionsAriaLabel }));
    const destinations = [
      ["Coach", props.onCoachTap],
      ["Leaders", props.onLeadersTap],
      ["Trophies", props.onTrophiesTap],
      ["Badges", props.onBadgesTap],
      ["Shop", props.onShopTap],
    ] as const;

    expect(shortcuts.getAllByRole("button")).toHaveLength(destinations.length);
    for (const [label, handler] of destinations) {
      const button = shortcuts.getByText(label).closest("button")!;
      await userEvent.click(button);
      expect(handler).toHaveBeenCalledTimes(1);
    }
    expect(props.onArenaPress).not.toHaveBeenCalled();
  });

  it("gives the hub exactly one control for opening the duel selector", async () => {
    render(<PlayHubScaffold {...props} />);
    const duel = screen.getByRole("button", { name: PLAY_HUB_COPY.arenaAriaLabel });
    await userEvent.click(duel);
    expect(props.onArenaPress).toHaveBeenCalledTimes(1);
  });

  it("shares the LEARN header: no mode switch, bare Connect, a settings gear", async () => {
    const { container } = render(<PlayHubScaffold {...props} isWalletConnected={false} />);
    expect(container.querySelector(".hub-app-mode-switch")).toBeNull();
    expect(screen.getByRole("button", { name: HUD_COPY.connectAriaLabel })).toHaveClass("learn-hub-wallet");
    await userEvent.click(screen.getByRole("button", { name: HUB_LITE_COPY.settingsLink }));
    expect(props.onSettingsTap).toHaveBeenCalledTimes(1);
  });

  it("shows Peones only for connected wallets", () => {
    const view = render(<PlayHubScaffold {...props} />);
    expect(screen.getByTestId("peones-chip")).toBeInTheDocument();
    expect(screen.queryByTestId("play-hub-account-chip")).not.toBeInTheDocument();
    view.rerender(<PlayHubScaffold {...props} isWalletConnected={false} />);
    expect(screen.queryByTestId("peones-chip")).not.toBeInTheDocument();
  });
});
