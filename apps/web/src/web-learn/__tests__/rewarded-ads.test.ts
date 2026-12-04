// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { requestRewardedPlacement } from "../rewarded-ads";

type Placement = Parameters<Parameters<typeof requestRewardedPlacement>[0]>[0];

describe("Learn Web H5 reward placement", () => {
  it("grants once after adViewed for the displayed placement", async () => {
    const show = vi.fn();
    const submit = (placement: Placement) => {
      expect(placement.name).toBe("bonus-exercise");
      placement.beforeReward(show);
      placement.beforeReward(show);
      placement.adViewed();
      placement.adViewed();
      placement.adDismissed();
      placement.adBreakDone();
    };
    await expect(requestRewardedPlacement(submit, () => true, "bonus-exercise")).resolves.toBe("earned");
    expect(show).toHaveBeenCalledTimes(1);
  });

  it.each(["empty", "dismissed", "navigation", "timeout"] as const)("withholds reward after %s", async (reason) => {
    let current = true;
    const result = requestRewardedPlacement((placement) => {
      if (reason === "timeout") return;
      if (reason !== "empty") placement.beforeReward(() => {});
      if (reason === "dismissed") placement.adDismissed();
      if (reason === "navigation") current = false;
      placement.adViewed();
      placement.adBreakDone();
    }, () => current, "hint-pack", 10);
    await expect(result).resolves.toBe(reason === "dismissed" || reason === "navigation" ? "dismissed" : "unavailable");
  });
});
