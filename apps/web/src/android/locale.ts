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

export function getInitialAndroidLocale(): Locale {
  let remembered: string | null = null;
  try {
    remembered = localStorage.getItem(storageKey);
  } catch {
    // Honor the device language when local storage is unavailable.
  }
  return detectAndroidLocale(navigator.languages ?? [navigator.language], remembered);
}

export function rememberAndroidLocale(locale: Locale): void {
  try {
    localStorage.setItem(storageKey, locale);
  } catch {
    // Navigation still applies the locale for the current session.
  }
}
