import type { RewardPurpose } from "@/lib/hints/authorization-context";

type Placement = {
  type: "reward";
  name: RewardPurpose;
  beforeReward(show: () => void): void;
  adViewed(): void;
  adDismissed(): void;
  adBreakDone(): void;
};

type Result = "earned" | "dismissed" | "unavailable" | "busy";
type H5Window = Window & { adsbygoogle?: { push(value: unknown): unknown } };

const LOAD_TIMEOUT = 12_000;
const PLACEMENT_TIMEOUT = 120_000;
let loading: Promise<H5Window["adsbygoogle"]> | undefined;
let inProgress = false;

function loadApi(publisher: string) {
  if (loading) return loading;
  const browser = window as H5Window;
  const request = new Promise<H5Window["adsbygoogle"]>((resolve) => {
    const script = document.createElement("script");
    const queue = browser.adsbygoogle ??= [] as unknown[];
    const timeout = setTimeout(failed, LOAD_TIMEOUT);
    function failed() {
      clearTimeout(timeout);
      script.remove();
      resolve(undefined);
    }
    script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + publisher;
    script.async = true;
    script.crossOrigin = "anonymous";
    script.dataset.adbreakTest = "on";
    script.onerror = failed;
    queue.push({
      preloadAdBreaks: "on",
      onReady() {
        clearTimeout(timeout);
        resolve(browser.adsbygoogle);
      },
    });
    document.head.append(script);
  });
  loading = request;
  void request.then((api) => { if (!api && loading === request) loading = undefined; });
  return request;
}

export function requestRewardedPlacement(
  place: (placement: Placement) => void,
  isCurrent: () => boolean,
  purpose: RewardPurpose,
  timeoutMs = PLACEMENT_TIMEOUT,
): Promise<Result> {
  return new Promise((resolve) => {
    let active = true;
    let shown = false;
    let result: Result = "unavailable";
    const timeout = setTimeout(() => finish("unavailable"), timeoutMs);
    function finish(outcome: Result) {
      if (!active) return;
      active = false;
      clearTimeout(timeout);
      resolve(isCurrent() ? outcome : "dismissed");
    }
    try {
      place({
        type: "reward",
        name: purpose,
        beforeReward(show) {
          if (!active || shown || !isCurrent() || document.hidden) return;
          shown = true;
          try { show(); } catch { finish("unavailable"); }
        },
        adViewed() {
          if (active && shown && result === "unavailable") result = "earned";
        },
        adDismissed() {
          if (active && shown && result === "unavailable") result = "dismissed";
        },
        adBreakDone() { finish(result); },
      });
    } catch {
      finish("unavailable");
    }
  });
}

export async function authorizeWebReward(
  isCurrent: () => boolean = () => true,
  purpose: RewardPurpose = "hint-pack",
): Promise<Result> {
  const publisher = process.env.CHESSCITO_WEB_H5_TEST_PUBLISHER;
  if (inProgress) return "busy";
  if (!publisher || !navigator.onLine || document.hidden || window.self !== window.top) return "unavailable";
  if (!isCurrent()) return "dismissed";
  inProgress = true;
  try {
    const api = await loadApi(publisher);
    if (!api) return "unavailable";
    if (!isCurrent() || document.hidden) return "dismissed";
    return await requestRewardedPlacement((placement) => api.push(placement), isCurrent, purpose);
  } catch {
    return "unavailable";
  } finally {
    inProgress = false;
  }
}
