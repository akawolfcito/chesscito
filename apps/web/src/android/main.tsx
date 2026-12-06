import { IS_WEB_LEARN } from "@/lib/runtime-platform";
import { isMiniPayEnv } from "@/lib/minipay";
import { HintAuthorizationProvider, type RewardPurpose } from "@/lib/hints/authorization-context";
import { configureAndroidIdentity } from "./identity";
import { configureAndroidBonusUnlocks } from "./bonus-unlocks";
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DesktopAppFrame } from "@/components/chrome/desktop-app-frame";
import { ThemeCssVariables } from "@/components/themes/theme-css-variables";
import { resolveDailyPuzzle } from "@/lib/daily/daily-puzzles";
import { todayUtc } from "@/lib/daily/progress";
import { setProgressStorage } from "@/lib/progress-storage";
import { EXERCISES } from "@/lib/game/exercises";
import type { PieceId } from "@/lib/game/types";
import { resolveMiniGameDeepLink } from "@/lib/minigames/deep-link";
import { baselineMiniGamePools } from "@/lib/minigames/pools";
import en from "@/lib/content/messages/en";
import es from "@/lib/content/messages/es";
import { initializeAndroidLocale, splitLocalizedPath, useAndroidLocation } from "./navigation";
import { AndroidPlayerProfile, type AndroidProfileGoogle, type AndroidBackupAccount } from "./player-profile";
import { createAndroidProgressAdapter, openAndroidProgress } from "./progress-store";
import "@/app/globals.css";
import "@/app/local-fonts.css";
import "./shell.css";
import "./screen-layout.css";
import "@/app/progressive-hint.css";

const LearnHub = lazy(async () => ({ default: (await import("@/components/hub/learn-hub-client")).LearnHubClient }));
const Exercises = lazy(async () => ({ default: (await import("@/components/exercises/exercises-screen")).ExercisesScreen }));
const Daily = lazy(async () => ({ default: (await import("@/app/[locale]/challenge/daily/challenge-daily-client")).ChallengeDailyClient }));
const MiniGames = lazy(async () => ({ default: (await import("@/components/hub/minigames-library")).MiniGamesLibrary }));
const Trophies = lazy(() => import("@/app/[locale]/trophies/page"));
const AdPrivacyOptions = lazy(async () => ({ default: (await import("./ad-privacy-options")).AndroidAdPrivacyOptions }));
const rewardedHintAuthorization = {
  requiresAd: true,
  PrivacyOptions: IS_WEB_LEARN ? undefined : function PrivacyOptions() {
    return <Suspense fallback={null}><AdPrivacyOptions /></Suspense>;
  },
  async authorize(isCurrent?: () => boolean, purpose?: RewardPurpose) {
    if (IS_WEB_LEARN) return (await import("../web-learn/rewarded-ads")).authorizeWebReward(isCurrent, purpose);
    return (await import("./hint-authorization")).authorizeAndroidHint(isCurrent, purpose);
  },
};

const storageListeners = new Set<() => void>();
let storageError = false;
function subscribeStorageError(listener: () => void) {
  storageListeners.add(listener);
  return () => { storageListeners.delete(listener); };
}
function getStorageError() {
  return storageError;
}
function setStorageError(value: boolean) {
  if (storageError === value) return;
  storageError = value;
  for (const listener of storageListeners) listener();
}

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const exercisePieces = new Set(Object.keys(EXERCISES).filter(
  (key) => EXERCISES[key as PieceId].length > 0,
));

function exercisePiece(piece: string | null | undefined): PieceId | undefined {
  return piece && exercisePieces.has(piece) ? piece as PieceId : undefined;
}

type LocalScreenProps = {
  pathname: string;
  params: URLSearchParams;
  google?: AndroidProfileGoogle;
  account?: AndroidBackupAccount;
};

function LocalScreen({ pathname, params, google, account }: LocalScreenProps) {
  switch (pathname.replace(/\/$/, "") || "/") {
    case "/exercises": {
      const deepLink = resolveMiniGameDeepLink({
        contentId: params.get("content") ?? undefined,
        origin: params.get("from") ?? undefined,
        pools: baselineMiniGamePools(),
      });
      const piece = exercisePiece(params.get("piece")) ?? exercisePiece(deepLink?.piece);
      const slot = params.get("slot") ?? undefined;
      const origin = deepLink?.origin ?? "exercise_path";
      return (
        <Exercises
          key={JSON.stringify([piece, slot, deepLink?.contentId, origin])}
          initialPiece={piece}
          slot={slot}
          initialContentId={deepLink?.contentId}
          initialContentOrigin={origin}
          initialContentBypassLock={deepLink?.bypassProgressionLock ?? false}
        />
      );
    }
    case "/challenge/daily": {
      const date = params.get("date");
      const today = date && datePattern.test(date) ? date : todayUtc();
      return <Daily today={today} puzzleData={resolveDailyPuzzle(today, params.get("puzzle") ?? undefined)} />;
    }
    case "/minigames":
      return <MiniGames labyrinthsOnly={params.get("filter") === "labyrinths"} />;
    case "/trophies":
      return <Trophies />;
    default:
      return (
        <LearnHub
          initialSheet={params.get("sheet") === "settings" ? "settings" : undefined}
          identitySlot={<AndroidPlayerProfile google={google} account={account} />}
        />
      );
  }
}

type AndroidRemote = {
  googleIdentity?: Promise<AndroidProfileGoogle | undefined>;
  backupAccount?: Promise<AndroidBackupAccount | undefined>;
};

function AndroidApp({ googleIdentity, backupAccount }: AndroidRemote) {
  const [account, setAccount] = useState<AndroidBackupAccount>();
  useEffect(() => {
    let active = true;
    void backupAccount?.then((next) => { if (active) setAccount(next); });
    return () => { active = false; };
  }, [backupAccount]);
  const [google, setGoogle] = useState<AndroidProfileGoogle>();
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void googleIdentity?.then((identity) => {
      if (!active || !identity) return;
      const reloadAfterRestore = () => {
        if (identity.wasRestored()) window.location.reload();
      };
      unsubscribe = identity.subscribe(reloadAfterRestore);
      reloadAfterRestore();
      setGoogle(identity);
    });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [googleIdentity]);
  const url = useAndroidLocation();
  const { locale, pathname } = splitLocalizedPath(url.pathname);
  const storageUnavailable = useSyncExternalStore(subscribeStorageError, getStorageError);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return (
    <NextIntlClientProvider locale={locale} messages={locale === "es" ? es : en}>
      <ThemeCssVariables />
      {storageUnavailable && (
        <p role="alert" className="bg-amber-100 px-3 py-2 text-center text-sm text-amber-950">
          {locale === "es"
            ? "El almacenamiento está limitado. Es posible que los cambios recientes no se guarden."
            : "Storage is limited. Recent changes may not be saved."}
        </p>
      )}
      <div className="flex min-h-[100dvh] justify-center">
        <div className="relative flex w-full flex-col text-foreground">
          <main className="flex flex-1 flex-col">
            <DesktopAppFrame>
              <Suspense fallback={null}>
                <LocalScreen pathname={pathname} params={url.searchParams} google={google} account={account} />
              </Suspense>
            </DesktopAppFrame>
          </main>
        </div>
      </div>
    </NextIntlClientProvider>
  );
}

const element = document.getElementById("root");
if (!element) throw new Error("Chesscito Learn root element is missing.");

async function initializeProgress(): Promise<AndroidRemote> {
  try {
    const web = IS_WEB_LEARN ? await (await import("../web-learn/account")).openWebLearnAccount() : undefined;
    const store = web?.store ?? await openAndroidProgress();
    const url = process.env.CHESSCITO_ANDROID_SUPABASE_URL;
    const publishableKey = process.env.CHESSCITO_ANDROID_SUPABASE_PUBLISHABLE_KEY;
    const sync = !web && url && publishableKey
      ? import("./progress-sync").then(async ({ startAndroidProgressSync }) => {
          const googleBridge = process.env.CHESSCITO_ANDROID_GOOGLE_OAUTH === "1"
            ? await import("./google-oauth-native").then(({ androidGoogleBridge }) => androidGoogleBridge()).catch(() => undefined)
            : undefined;
          return startAndroidProgressSync(store, {
            url,
            publishableKey,
            googleBridge,
            enableGoogleRestore: process.env.CHESSCITO_ANDROID_GOOGLE_RESTORE === "1",
          });
        }).catch(() => null)
      : Promise.resolve(null);
    await configureAndroidIdentity(store, () => {
      if (web) web.notify();
      else void sync.then((service) => service?.notify());
    })
      .then(() => configureAndroidBonusUnlocks(store))
      .catch(() => setStorageError(true));
    const adapter = createAndroidProgressAdapter(store, {
      onSaved(shouldSync) {
        setStorageError(false);
        web?.notify();
        if (shouldSync) void sync.then((service) => service?.notify());
      },
      onError() {
        setStorageError(true);
      },
    });
    setProgressStorage(adapter);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void adapter.retry();
    });
    web?.setBeforeAccountChange(adapter.flushForAccountChange);
    void sync.then((service) => service?.setBeforeRestore(adapter.flushForAccountChange));
    return {
      googleIdentity: web ? Promise.resolve(web.google) : sync.then((service) => service?.identity),
      backupAccount: web ? Promise.resolve(web.account) : sync.then((service) => service?.account),
    };
  } catch {
    setStorageError(true);
    return {};
  }
}

if (IS_WEB_LEARN && isMiniPayEnv()) {
  const { locale } = splitLocalizedPath(location.pathname);
  location.replace(locale === "es" ? "/es" : "/");
} else {
  if (!IS_WEB_LEARN) initializeAndroidLocale();
  const root = createRoot(element);
  void initializeProgress().then(({ googleIdentity, backupAccount }) => {
    if (IS_WEB_LEARN) initializeAndroidLocale();
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <HintAuthorizationProvider value={rewardedHintAuthorization}>
          <AndroidApp googleIdentity={googleIdentity} backupAccount={backupAccount} />
        </HintAuthorizationProvider>
      </QueryClientProvider>,
    );
  });
}
