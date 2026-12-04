import { IS_WEB_LEARN } from "@/lib/runtime-platform";
import { routing, type Locale } from "@/i18n/routing";

const storageKey = "chesscito:android:locale:v1";

function supportedLocale(value: string | null | undefined): Locale | undefined {
  return routing.locales.find((locale) => locale === value);
}

export function detectAndroidLocale(
  languages: readonly string[],
  remembered?: string | null,
): Locale {
  return supportedLocale(remembered)
    ?? languages.map((tag) => supportedLocale(tag.toLowerCase().split("-")[0])).find(Boolean)
    ?? routing.defaultLocale;
}

export function readRememberedLearnLocale(): Locale | undefined {
  let remembered: string | null = null;
  try {
    remembered = localStorage.getItem(storageKey);
  } catch {
    // Honor the device language when local storage is unavailable.
  }
  return supportedLocale(remembered);
}

export function getInitialAndroidLocale(): Locale {
  return detectAndroidLocale(navigator.languages ?? [navigator.language], readRememberedLearnLocale());
}

export function rememberAndroidLocale(locale: Locale): void {
  try {
    if (localStorage.getItem(storageKey) === locale) return;
    localStorage.setItem(storageKey, locale);
    if (IS_WEB_LEARN) window.dispatchEvent(new Event("chesscito:learn-web-locale"));
  } catch {
    // Navigation still applies the locale for the current session.
  }
}
