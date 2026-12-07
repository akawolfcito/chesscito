import { describe, expect, it, vi } from "vitest";
import { renderWithIntl as render } from "@/test-utils/render-with-intl";
import CoachHistoryPage from "../page";

vi.mock("wagmi", () => ({ useAccount: () => ({ address: undefined }) }));
vi.mock("@/i18n/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/wallet/use-connect-wallet", () => ({ useConnectWallet: () => ({ connectWallet: vi.fn() }) }));
vi.mock("@/lib/coach/use-coach-credits", () => ({ useCoachCredits: () => ({ credits: 0 }) }));
vi.mock("@/lib/pro/use-is-pro-active", () => ({ useIsProActive: () => false }));

describe("Coach history (Journal) header", () => {
  // Every full-screen surface closes with the X, never a back arrow.
  it("uses the close control, not a back arrow", () => {
    const { container } = render(<CoachHistoryPage />);
    expect(container.querySelector('[data-component="contextual-header"]')).toHaveAttribute(
      "data-variant",
      "close-control",
    );
  });
});
