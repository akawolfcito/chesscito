import type { RewardPurpose } from "@/lib/hints/authorization-context";
import { App } from "@capacitor/app";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import {
  AdMob,
  AdmobConsentStatus,
  MaxAdContentRating,
  RewardAdPluginEvents,
} from "@capacitor-community/admob";

export type AndroidHintAuthorization = "earned" | "dismissed" | "unavailable" | "busy";

// Google's public Android rewarded demo unit: the default for every build.
const ANDROID_REWARDED_TEST_UNIT = "ca-app-pub-3940256099942544/5224354917";
// Chesscito Learn "learn-rewarded" unit. Public by nature (it ships in the
// APK). Only a release built with CHESSCITO_ANDROID_ADMOB_LIVE=1 uses it, so
// QA and local builds never request (or tap) live ads.
const ANDROID_REWARDED_LIVE_UNIT = "ca-app-pub-9719536972590457/3937317832";

function rewardedUnit(): string {
  return process.env.CHESSCITO_ANDROID_ADMOB_LIVE === "1" ? ANDROID_REWARDED_LIVE_UNIT : ANDROID_REWARDED_TEST_UNIT;
}
const DISMISSAL_GRACE_MS = 750;
const RETRY_DELAY_MS = 750;

// Android Google Mobile Ads AdRequest error codes. The Capacitor bridge
// exposes code/message, but omits AdError.getDomain(). Never log raw messages.
const LOAD_ERROR_LABELS = new Map([
  [0, "internal"],
  [1, "invalid-request"],
  [2, "network"],
  [3, "no-fill"],
  [8, "app-id-missing"],
  [9, "mediation-no-fill"],
  [11, "invalid-ad-string"],
]);

function reportFailure(stage: string, error?: unknown): number | null {
  const details = error && typeof error === "object" ? error as { code?: unknown; domain?: unknown } : null;
  const code = typeof details?.code === "number" && Number.isSafeInteger(details.code) ? details.code : null;
  const domain = details?.domain === "com.google.android.gms.ads" ? details.domain : "not-exposed";
  console.info("[Chesscito Rewarded]", JSON.stringify({
    state: "error", stage, domain, code,
    message: stage === "loading" && code !== null ? LOAD_ERROR_LABELS.get(code) ?? "unknown" : "native-error",
    online: navigator.onLine, initialized,
  }));
  return code;
}

function canRequestNow(isCurrent: () => boolean): boolean {
  return isCurrent() && navigator.onLine && document.visibilityState !== "hidden";
}

async function isForeground(isCurrent: () => boolean): Promise<boolean> {
  if (!canRequestNow(isCurrent)) return false;
  const { isActive } = await App.getState();
  return isActive && canRequestNow(isCurrent);
}

async function prepareAd(): Promise<{ ready: boolean; code: number | null }> {
  let failure: unknown;
  const listener = await AdMob.addListener(RewardAdPluginEvents.FailedToLoad, (error) => { failure = error; });
  try {
    console.debug("[Chesscito Rewarded] loading");
    const adId = rewardedUnit();
    const ad = await AdMob.prepareRewardVideoAd({ adId });
    if (ad.adUnitId !== adId) return { ready: false, code: reportFailure("ad-unit") };
    console.debug("[Chesscito Rewarded] ready");
    return { ready: true, code: null };
  } catch (error) {
    return { ready: false, code: reportFailure("loading", failure ?? error) };
  } finally {
    await Promise.allSettled([listener.remove()]);
  }
}

let inProgress = false;
let initialized = false;
let privacyOptionsRequired = false;
const privacyOptionsListeners = new Set<() => void>();

export function getAndroidAdPrivacyOptionsRequired(): boolean {
  return privacyOptionsRequired;
}

export function subscribeToAndroidAdPrivacyOptions(listener: () => void): () => void {
  privacyOptionsListeners.add(listener);
  return () => privacyOptionsListeners.delete(listener);
}

function setPrivacyOptionsRequired(required: boolean) {
  if (required === privacyOptionsRequired) return;
  privacyOptionsRequired = required;
  privacyOptionsListeners.forEach((listener) => listener());
}

function canUseNativeAds(): boolean {
  return Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("AdMob");
}

async function obtainConsent(): Promise<boolean> {
  // Adult audience (Play Console target audience 18+): no under-age tag.
  let info = await AdMob.requestConsentInfo({});
  setPrivacyOptionsRequired(info.privacyOptionsRequirementStatus === "REQUIRED");
  if (info.status === AdmobConsentStatus.REQUIRED && info.isConsentFormAvailable) {
    info = await AdMob.showConsentForm();
    setPrivacyOptionsRequired(info.privacyOptionsRequirementStatus === "REQUIRED");
  }
  return info.canRequestAds;
}

export async function showAndroidAdPrivacyOptions(): Promise<boolean> {
  if (!canUseNativeAds() || !privacyOptionsRequired || inProgress) return false;
  inProgress = true;
  try {
    await AdMob.showPrivacyOptionsForm();
    return true;
  } catch {
    return false;
  } finally {
    inProgress = false;
  }
}

async function presentAd(isCurrent: () => boolean): Promise<AndroidHintAuthorization> {
  const handles: PluginListenerHandle[] = [];
  let rewardEarned = false;
  let dismissed = false;
  let dismissalTimer: ReturnType<typeof setTimeout> | undefined;
  let settle: (result: AndroidHintAuthorization) => void = () => {};
  const result = new Promise<AndroidHintAuthorization>((resolve) => {
    settle = resolve;
  });

  try {
    handles.push(await AdMob.addListener(RewardAdPluginEvents.Dismissed, () => {
      if (dismissed) return;
      dismissed = true;
      console.debug("[Chesscito Rewarded] consumed: dismissed");
      if (rewardEarned) settle("earned");
      else dismissalTimer = setTimeout(() => settle("dismissed"), DISMISSAL_GRACE_MS);
    }));
    handles.push(await AdMob.addListener(RewardAdPluginEvents.FailedToShow, (error) => {
      reportFailure("showing", error);
      settle("unavailable");
    }));

    // This per-ad call resolves after onUserEarnedReward. It can stay pending
    // when the ad is closed early. Scope rewards to their originating call.
    if (!(await isForeground(isCurrent))) return "dismissed";
    console.debug("[Chesscito Rewarded] showing");
    void AdMob.showRewardVideoAd({ adId: rewardedUnit() }).then(
      (reward) => {
        if (!(reward?.amount > 0)) return;
        rewardEarned = true;
        console.debug("[Chesscito Rewarded] rewarded");
        if (dismissed) settle("earned");
      },
      (error) => {
        if (!dismissed) reportFailure("showing", error);
        settle("unavailable");
      },
    );
    return await result;
  } finally {
    clearTimeout(dismissalTimer);
    await Promise.allSettled(handles.map((handle) => handle.remove()));
  }
}

/** Call only after hint validation and explicit acceptance of the ad. */
export async function authorizeAndroidHint(
  isCurrent: () => boolean = () => true,
  purpose: RewardPurpose = "hint-pack",
): Promise<AndroidHintAuthorization> {
  if (!canUseNativeAds() || !canRequestNow(isCurrent)) {
    console.debug("[Chesscito Rewarded]", { state: "unavailable", online: navigator.onLine });
    return "unavailable";
  }
  if (inProgress) return "busy";
  inProgress = true;
  console.debug(`[Chesscito Rewarded] purpose=${purpose}`);
  let stage = "consent";
  try {
    if (!(await isForeground(isCurrent))) return "dismissed";
    const allowed = await obtainConsent();
    console.debug(`[Chesscito Rewarded] consentAllowsRequests=${allowed}`);
    if (!allowed) return "unavailable";
    if (!(await isForeground(isCurrent))) return "dismissed";
    if (!initialized) {
      stage = "initialize";
      // Not child-directed: the audience is adults. The rating stays General
      // because the brand is family-friendly.
      await AdMob.initialize({ maxAdContentRating: MaxAdContentRating.General });
      initialized = true;
    }
    if (!(await isForeground(isCurrent))) return "dismissed";
    // Rewarded ads are single-use. Load on each accepted opt-in and never
    // preload after close. Retry a classified network error once only.
    stage = "loading";
    let load = await prepareAd();
    if (!load.ready && load.code === 2 && canRequestNow(isCurrent)) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      if (!(await isForeground(isCurrent))) return "dismissed";
      load = await prepareAd();
    }
    if (!load.ready) return "unavailable";
    stage = "showing";
    return await presentAd(isCurrent);
  } catch (error) {
    reportFailure(stage, error);
    return "unavailable";
  } finally {
    inProgress = false;
  }
}
