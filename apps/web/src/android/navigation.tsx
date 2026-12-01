import { forwardRef, useMemo, useSyncExternalStore, type ComponentPropsWithoutRef, type MouseEvent } from "react";
import { routing, type Locale } from "@/i18n/routing";
import { getInitialAndroidLocale, rememberAndroidLocale } from "./locale";

const navigationEvent = "chesscito:android-navigation";
const defaultLocale = routing.defaultLocale;

function subscribe(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener(navigationEvent, listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener(navigationEvent, listener);
  };
}

function currentLocation() {
  const { pathname, search, hash } = window.location;
  return pathname + search + hash;
}

export function useAndroidLocation() {
  const location = useSyncExternalStore(subscribe, currentLocation);
  return useMemo(() => new URL(location, window.location.origin), [location]);
}

export function splitLocalizedPath(pathname: string) {
  const [, prefix] = pathname.split("/");
  const locale = routing.locales.find((code) => code === prefix);
  return {
    locale: locale ?? defaultLocale,
    explicitLocale: locale,
    pathname: locale ? pathname.slice(locale.length + 1) || "/" : pathname,
  };
}

function localizeHref(href: string, locale: Locale, explicit?: Locale) {
  if (!href.startsWith("/") || href.startsWith("//")) return href;
  const url = new URL(href, window.location.origin);
  const explicitPrefix = routing.locales.find(
    (code) => url.pathname === `/${code}` || url.pathname.startsWith(`/${code}/`),
  );
  const suffix = splitLocalizedPath(url.pathname).pathname;
  const resolved = explicit ?? explicitPrefix ?? locale;
  const prefix = resolved === defaultLocale ? "" : `/${resolved}`;
  return (suffix === "/" ? prefix || "/" : prefix + suffix) + url.search + url.hash;
}

export function initializeAndroidLocale() {
  const { pathname, search, hash } = window.location;
  if (splitLocalizedPath(pathname).explicitLocale) return;
  const preferred = getInitialAndroidLocale();
  if (preferred !== defaultLocale) {
    window.history.replaceState(window.history.state, "", localizeHref(pathname + search + hash, preferred));
  }
}

function destinationFor(
  href: string,
  localize: boolean,
  currentLocale: Locale,
  nextLocale?: Locale,
) {
  if (!localize) return href;
  if (nextLocale) {
    rememberAndroidLocale(nextLocale);
    if (href === splitLocalizedPath(window.location.pathname).pathname) {
      return localizeHref(href + window.location.search + window.location.hash, currentLocale, nextLocale);
    }
  }
  return localizeHref(href, currentLocale, nextLocale);
}

function navigate(href: string, replace: boolean) {
  const url = new URL(href, window.location.href);
  if (url.origin !== window.location.origin) {
    if (url.protocol === "https:" || url.protocol === "mailto:") window.location.assign(url);
    return;
  }
  const next = url.pathname + url.search + url.hash;
  if (next === currentLocation()) return;
  if (replace) window.history.replaceState(window.history.state, "", next);
  else window.history.pushState(null, "", next);
  window.dispatchEvent(new Event(navigationEvent));
}

export function usePathname() {
  return splitLocalizedPath(useAndroidLocation().pathname).pathname;
}

export function useSearchParams() {
  return useAndroidLocation().searchParams;
}

export function useAndroidRouter(localize: boolean) {
  const { pathname } = useAndroidLocation();
  const { locale } = splitLocalizedPath(pathname);
  return useMemo(() => ({
    push(href: string, options?: { locale?: Locale }) {
      navigate(destinationFor(href, localize, locale, options?.locale), false);
    },
    replace(href: string, options?: { locale?: Locale }) {
      navigate(destinationFor(href, localize, locale, options?.locale), true);
    },
    back() {
      window.history.back();
    },
    forward() {
      window.history.forward();
    },
    refresh() {
      window.dispatchEvent(new Event(navigationEvent));
    },
    prefetch() {
      // Every routed screen is part of the installed bundle.
    },
  }), [locale, localize]);
}

export function useRouter() {
  return useAndroidRouter(true);
}

export type AndroidLinkProps = Omit<ComponentPropsWithoutRef<"a">, "href"> & {
  href: string;
  locale?: Locale;
  prefetch?: boolean | null;
  replace?: boolean;
  scroll?: boolean;
};

function plainClick(event: MouseEvent<HTMLAnchorElement>) {
  return event.button === 0 && !event.defaultPrevented &&
    !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export const AndroidLink = forwardRef<HTMLAnchorElement, AndroidLinkProps & { localize?: boolean }>(
  function AndroidLink({ href, locale, localize = true, prefetch: _prefetch, replace, scroll: _scroll, onClick, ...props }, ref) {
    const location = useAndroidLocation();
    const destination = localize ? localizeHref(href, splitLocalizedPath(location.pathname).locale, locale) : href;
    return (
      <a {...props} ref={ref} href={destination} onClick={(event) => {
        onClick?.(event);
        if (!plainClick(event) || props.download || (props.target && props.target !== "_self")) return;
        if (event.currentTarget.origin !== location.origin) return;
        event.preventDefault();
        navigate(destination, replace === true);
      }} />
    );
  },
);

export const Link = AndroidLink;
