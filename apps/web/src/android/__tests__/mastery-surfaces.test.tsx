import { beforeEach, describe, expect, it, vi } from "vitest";
import { BadgeSheet } from "@/components/exercises/badge-sheet";
import { TrophiesSheet } from "@/components/exercises/trophies-sheet";
import { badgeRequiredCount, EXERCISES } from "@/lib/game/exercises";
import { pieceProgressStorageKey } from "@/lib/lite-progress-storage";
import { renderWithIntl, screen, within } from "@/test-utils/render-with-intl";

vi.mock("@/lib/runtime-platform", () => ({ IS_LOCAL_LEARN: true }));
vi.mock("@/lib/feature-flags", async (load) => ({
  ...await load<typeof import("@/lib/feature-flags")>(),
  CHESSCITO_LITE_MODE: true,
}));
vi.mock("wagmi", () => import("@/android/shims/wagmi"));
vi.mock("@/lib/wallet/use-connect-wallet", () => ({
  useConnectWallet: () => ({ connectWallet: vi.fn(), isConnecting: false }),
}));

function saveRookCompletions(completed: number, points: number) {
  const stars = Object.fromEntries(EXERCISES.rook.slice(0, completed).map(({ id }) => [id, points]));
  localStorage.setItem(pieceProgressStorageKey("rook"), JSON.stringify({ stars }));
}

function openBadges() {
  renderWithIntl(
    <BadgeSheet open onOpenChange={() => {}} showTrigger={false} showNotification={false}
      badgesClaimed={{ rook: false, bishop: false, knight: false, pawn: false, queen: false, king: false }}
      onClaim={() => { throw new Error("Android has no claim transaction."); }} isClaimBusy={false} />,
  );
  const card = screen.getByText("Rook Ascendant").closest(".badge-card");
  if (!(card instanceof HTMLElement)) throw new Error("Rook badge card not rendered.");
  return within(card);
}

describe("Android mastery surfaces", () => {
  beforeEach(() => localStorage.clear());

  it("recognizes a badge automatically when the canonical completion threshold is reached with one star", () => {
    saveRookCompletions(badgeRequiredCount(EXERCISES.rook.length), 1);
    expect(openBadges().getAllByText("Owned")).not.toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Claim Badge" })).not.toBeInTheDocument();
  });

  it("does not substitute star total for the completion threshold", () => {
    saveRookCompletions(badgeRequiredCount(EXERCISES.rook.length) - 1, 3);
    expect(openBadges().getByText("Locked")).toBeInTheDocument();
  });

  it("shows educational trophies for Daily Focus independently of piece badges", () => {
    renderWithIntl(<TrophiesSheet open showTrigger={false} onOpenChange={() => {}} />);
    expect(screen.getByText("First Focus Day")).toBeInTheDocument();
    expect(screen.queryByText("Rook Ascendant")).not.toBeInTheDocument();
  });
});
