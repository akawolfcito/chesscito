import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getMessages, setRequestLocale } from 'next-intl/server';
import '../globals.css';
import '../progressive-hint.css';

import { AppRouteProviders } from "@/components/app-route-providers"
import { DesktopAppFrame } from "@/components/chrome/desktop-app-frame"
import { routing } from "@/i18n/routing"
import { CHESSCITO_MODE } from "@/lib/feature-flags"
import "@/app/local-fonts.css"

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://www.chesscito.com";
const IS_LEARN_MODE = CHESSCITO_MODE === "learn";
const APP_TITLE = IS_LEARN_MODE ? "Chesscito Learn" : "chesscito";
const APP_DESCRIPTION = IS_LEARN_MODE
  ? "Daily pre-chess training for learning chess piece movement in MiniPay."
  : "MiniPay MiniApp for playful cognitive enrichment through pre-chess challenges.";
const SOCIAL_DESCRIPTION = IS_LEARN_MODE
  ? "Build a daily training habit while learning chess piece movements on Celo."
  : "Learn chess piece movements with gamified on-chain challenges on Celo.";

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: APP_TITLE,
  description: APP_DESCRIPTION,
  icons: {
    icon: '/favicon.ico',
    apple: '/apple-icon.png',
  },
  alternates: {
    /**
     * Under `localePrefix: "as-needed"` the default locale (EN)
     * serves at the bare root and ES nests under `/es`. Per-page
     * surfaces inherit this layout metadata, so EN / ES / x-default
     * get emitted on every page via a single declaration. Google +
     * Bing read `x-default` as the fallback when no locale matches
     * the user.
     */
    languages: {
      en: '/',
      es: '/es',
      'x-default': '/',
    },
  },
  openGraph: {
    title: APP_TITLE,
    description: SOCIAL_DESCRIPTION,
    url: BASE_URL,
    // Candy-branded OG rendered via Satori (replaces the stale v1 dark-wizard
    // /art/og-home.jpg). Portrait 1080×1350, same CardShell as the share cards.
    images: [{ url: '/api/og/home', width: 1080, height: 1350, type: 'image/jpeg' }],
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: APP_TITLE,
    description: SOCIAL_DESCRIPTION,
    images: ['/api/og/home'],
  },
  other: {
    'talentapp:project_verification': '24912a54c2fbb019a7fd89ea904c1355dc572b6f955d4146c3078576fb4c77513b57c9f59e765b9fc63400005bcb9948f88b266c8862be94aef6d2adbf8473ee',
  },
};

export const viewport: Viewport = {
  themeColor: '#0b1220',
  // Sprint 4 commit O (2026-06-08) — disable browser-level zoom
  // globally for game-UX hygiene. Rationale:
  //   - The drag-to-move gesture (commit N) competes with pinch-zoom
  //     when the user uses two fingers; disabling pinch prevents
  //     accidental zooms mid-drag.
  //   - Double-tap-zoom on iOS Safari fires when the user does
  //     tap-piece-then-tap-target in rapid succession — the legacy
  //     tap flow becomes janky. Removing it cleans the gesture model.
  //   - Chesscito is visual-first (project memory rule); legibility
  //     does not depend on text zoom because hit-targets are ≥44px
  //     and chips/labels are candy-large by design.
  //   - Accessibility note: low-vision users retain OS-level zoom
  //     (iOS Settings → Accessibility → Zoom, Android equivalent),
  //     which applies above the browser and still works. We trade
  //     in-browser zoom (which we never benefited from) for game
  //     gesture stability.
  // If a future route needs pinch-zoom (e.g. lore reading mode), the
  // container can opt back in with `touch-action: pinch-zoom`.
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: { locale: string };
}) {
  const { locale } = params;
  if (!hasLocale(routing.locales, locale)) {
    notFound();
  }
  setRequestLocale(locale);
  const messages = await getMessages();

  return (
    <html
      lang={locale}
      className="dark chesscito-fonts"
      suppressHydrationWarning
    >
      <head>
        <link rel="preload" href="/fonts/fredoka-variable-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/rowdies-300-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/rowdies-400-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/rowdies-700-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/lilita-400-latin.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        {/* Route surfaces own their mobile width constraints. The canonical
            root now renders the Hub and DesktopAppFrame supplies its app
            shell treatment without reintroducing a global 390px clamp. */}
        <NextIntlClientProvider locale={locale} messages={messages}>
          <div className="flex min-h-[100dvh] justify-center">
            <div className="relative flex w-full flex-col text-foreground">
              <AppRouteProviders>
                <main className="flex flex-1 flex-col">
                  <DesktopAppFrame>{children}</DesktopAppFrame>
                </main>
              </AppRouteProviders>
            </div>
          </div>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
