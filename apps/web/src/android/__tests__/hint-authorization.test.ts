import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  listeners: new Map<string, (error?: { code: number }) => void>(),
  foreground: vi.fn(async () => ({ isActive: true })),
  consent: vi.fn(),
  consentForm: vi.fn(),
  privacyForm: vi.fn(),
  initialize: vi.fn(),
  prepare: vi.fn(async ({ adId }: { adId: string }) => ({ adUnitId: adId })),
  show: vi.fn(),
}));

vi.mock("@capacitor/app", () => ({ App: { getState: mocks.foreground } }));
vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => "android", isPluginAvailable: () => true },
}));
vi.mock("@capacitor-community/admob", () => ({
  AdMob: {
    requestConsentInfo: mocks.consent,
    showConsentForm: mocks.consentForm,
    showPrivacyOptionsForm: mocks.privacyForm,
    initialize: mocks.initialize,
    prepareRewardVideoAd: mocks.prepare,
    showRewardVideoAd: mocks.show,
    addListener: async (event: string, callback: (error?: { code: number }) => void) => {
      mocks.listeners.set(event, callback);
      return { remove: async () => { mocks.listeners.delete(event); } };
    },
  },
  MaxAdContentRating: { General: "General" },
  AdmobConsentStatus: { REQUIRED: "REQUIRED" },
  RewardAdPluginEvents: { Dismissed: "dismissed", FailedToShow: "failed", FailedToLoad: "failed-load" },
}));

function deferReward() {
  let earn: (reward: { amount: number }) => void = () => {};
  const promise = new Promise<{ amount: number }>((resolve) => { earn = resolve; });
  return { promise, earn: () => earn({ amount: 1 }) };
}

describe("Android rewarded hints", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.useFakeTimers();
    mocks.listeners.clear();
    mocks.consent.mockResolvedValue({ canRequestAds: true });
  });

  afterEach(() => vi.useRealTimers());

  it("uses the live Chesscito Learn unit only when the build opts in", async () => {
    vi.stubEnv("CHESSCITO_ANDROID_ADMOB_LIVE", "1");
    try {
      const { authorizeAndroidHint } = await import("../hint-authorization");
      const reward = deferReward();
      mocks.show.mockReturnValue(reward.promise);
      const pending = authorizeAndroidHint();
      await vi.advanceTimersByTimeAsync(0);
      expect(mocks.prepare).toHaveBeenCalledWith({ adId: "ca-app-pub-9719536972590457/3937317832" });
      expect(mocks.show).toHaveBeenCalledWith({ adId: "ca-app-pub-9719536972590457/3937317832" });
      reward.earn();
      await vi.advanceTimersByTimeAsync(0);
      mocks.listeners.get("dismissed")?.();
      expect(await pending).toBe("earned");
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("requires an earned callback and dismissal to grant access", async () => {
    const { authorizeAndroidHint } = await import("../hint-authorization");
    const reward = deferReward();
    mocks.show.mockReturnValue(reward.promise);

    const settled = vi.fn();
    const pending = authorizeAndroidHint().then(settled);
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.show).toHaveBeenCalledOnce();
    // Adult audience: no child-directed / under-age tags, and personalisation
    // is left to the UMP consent result instead of a hard-coded npa.
    expect(mocks.consent).toHaveBeenCalledWith({});
    expect(mocks.initialize).toHaveBeenCalledWith({ maxAdContentRating: "General" });
    expect(mocks.prepare).toHaveBeenCalledWith({ adId: "ca-app-pub-3940256099942544/5224354917" });
    expect(await authorizeAndroidHint()).toBe("busy");

    reward.earn();
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).not.toHaveBeenCalled();

    const dismiss = mocks.listeners.get("dismissed");
    dismiss?.();
    dismiss?.();
    await pending;
    expect(settled).toHaveBeenCalledExactlyOnceWith("earned");
    expect(mocks.listeners.size).toBe(0);
  });

  it("dismisses unearned ads and keeps a delayed reward with its original ad", async () => {
    const { authorizeAndroidHint } = await import("../hint-authorization");
    const firstReward = deferReward();
    const secondReward = deferReward();
    mocks.show.mockReturnValueOnce(firstReward.promise).mockReturnValueOnce(secondReward.promise);

    const first = authorizeAndroidHint();
    await vi.advanceTimersByTimeAsync(0);
    mocks.listeners.get("dismissed")?.();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await first).toBe("dismissed");

    const second = authorizeAndroidHint();
    await vi.advanceTimersByTimeAsync(0);
    firstReward.earn();
    mocks.listeners.get("dismissed")?.();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await second).toBe("dismissed");
  });

  it("requires UMP authorization and exposes the privacy link when required", async () => {
    const {
      authorizeAndroidHint,
      getAndroidAdPrivacyOptionsRequired,
      subscribeToAndroidAdPrivacyOptions,
      showAndroidAdPrivacyOptions,
    } = await import("../hint-authorization");
    mocks.consent.mockResolvedValue({
      status: "REQUIRED", isConsentFormAvailable: true, canRequestAds: false,
      privacyOptionsRequirementStatus: "REQUIRED",
    });
    mocks.consentForm.mockResolvedValue({
      canRequestAds: false, privacyOptionsRequirementStatus: "REQUIRED",
    });
    const changed = vi.fn();
    const unsubscribe = subscribeToAndroidAdPrivacyOptions(changed);

    expect(await authorizeAndroidHint()).toBe("unavailable");
    expect(mocks.consentForm).toHaveBeenCalledOnce();
    expect(mocks.initialize).not.toHaveBeenCalled();
    expect(mocks.prepare).not.toHaveBeenCalled();
    expect(changed).toHaveBeenCalledOnce();
    expect(getAndroidAdPrivacyOptionsRequired()).toBe(true);
    expect(await showAndroidAdPrivacyOptions()).toBe(true);
    expect(mocks.privacyForm).toHaveBeenCalledOnce();
    unsubscribe();
  });

  it("does not show an ad when no inventory is available", async () => {
    const { authorizeAndroidHint } = await import("../hint-authorization");
    mocks.prepare.mockImplementationOnce(async () => {
      mocks.listeners.get("failed-load")?.({ code: 3 });
      throw new Error("no fill");
    });

    expect(await authorizeAndroidHint()).toBe("unavailable");
    expect(mocks.show).not.toHaveBeenCalled();
    expect(mocks.prepare).toHaveBeenCalledOnce();
  });
  it("does not initialize the SDK or request consent while offline", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      const { authorizeAndroidHint } = await import("../hint-authorization");
      expect(await authorizeAndroidHint()).toBe("unavailable");
      expect(mocks.consent).not.toHaveBeenCalled();
      expect(mocks.show).not.toHaveBeenCalled();
    } finally {
      online.mockRestore();
    }
  });

  it("does not grant access on a native presentation error", async () => {
    const { authorizeAndroidHint } = await import("../hint-authorization");
    const reward = deferReward();
    mocks.show.mockReturnValue(reward.promise);
    const result = authorizeAndroidHint();
    await vi.advanceTimersByTimeAsync(0);
    mocks.listeners.get("failed")?.();
    expect(await result).toBe("unavailable");
    reward.earn();
    expect(mocks.listeners.size).toBe(0);
  });

  it("tries one more time for a native network error and only shows the fresh ad", async () => {
    const { authorizeAndroidHint } = await import("../hint-authorization");
    const reward = deferReward();
    mocks.show.mockReturnValue(reward.promise);
    mocks.prepare.mockImplementationOnce(async () => {
      mocks.listeners.get("failed-load")?.({ code: 2 });
      throw new Error("network error");
    });

    const result = authorizeAndroidHint();
    await vi.advanceTimersByTimeAsync(749);
    expect(mocks.prepare).toHaveBeenCalledOnce();
    expect(mocks.show).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(mocks.prepare).toHaveBeenCalledTimes(2);
    expect(mocks.show).toHaveBeenCalledExactlyOnceWith({ adId: "ca-app-pub-3940256099942544/5224354917" });
    reward.earn();
    mocks.listeners.get("dismissed")?.();
    expect(await result).toBe("earned");
  });

  it("drops a prepared ad if the originating exercise closes while loading", async () => {
    const { authorizeAndroidHint } = await import("../hint-authorization");
    let active = true;
    mocks.prepare.mockImplementationOnce(async ({ adId }) => {
      active = false;
      return { adUnitId: adId };
    });
    expect(await authorizeAndroidHint(() => active)).toBe("dismissed");
    expect(mocks.show).not.toHaveBeenCalled();
    expect(mocks.listeners.size).toBe(0);
  });

  it("does not start consent or ad loading while the document is hidden", async () => {
    const visibility = vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    try {
      const { authorizeAndroidHint } = await import("../hint-authorization");
      expect(await authorizeAndroidHint()).toBe("unavailable");
      expect(mocks.consent).not.toHaveBeenCalled();
    } finally {
      visibility.mockRestore();
    }
  });

  it("does not request or show an ad if the Android activity is in the background", async () => {
    const { authorizeAndroidHint } = await import("../hint-authorization");
    mocks.foreground.mockResolvedValueOnce({ isActive: false });
    expect(await authorizeAndroidHint()).toBe("dismissed");
    expect(mocks.consent).not.toHaveBeenCalled();
    expect(mocks.prepare).not.toHaveBeenCalled();
  });

  it("prepares a distinct rewarded ad on each voluntary authorization", async () => {
    const { authorizeAndroidHint } = await import("../hint-authorization");
    for (let playback = 1; playback <= 2; playback++) {
      const reward = deferReward();
      mocks.show.mockReturnValueOnce(reward.promise);
      const result = authorizeAndroidHint();
      await vi.advanceTimersByTimeAsync(0);
      expect(mocks.prepare).toHaveBeenCalledTimes(playback);
      expect(mocks.show).toHaveBeenCalledTimes(playback);
      reward.earn();
      mocks.listeners.get("dismissed")?.();
      expect(await result).toBe("earned");
      expect(mocks.listeners.size).toBe(0);
    }
    expect(mocks.initialize).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(5000);
    expect(mocks.prepare).toHaveBeenCalledTimes(2);
  });

});
