import type { Locale } from "@/i18n/routing";
import type { PreferredMode } from "@/lib/onboarding/types";

/**
 * Everything the /links page offers, in display order.
 *
 * To add a book (a new volume or a special edition), add one entry to
 * `FEATURED_PRODUCTS` and its cover to `public/art/books/`. No component
 * changes. Copy lives here, per locale, so a product is a single edit.
 */
type Localized<T> = Record<Locale, T>;

type CoverImage = { src: string; width: number; height: number };

type ProductCopy = {
  title: string;
  /** Short line under the title: what it is and who it is for. */
  subtitle: string;
  description: string;
  cta: string;
};

export type AppProduct = {
  kind: "app";
  id: string;
  href: string;
  copy: Localized<ProductCopy>;
};

export type BookProduct = {
  kind: "book";
  id: string;
  /** Full commercial name, used as the cover's alternative text. */
  fullTitle: string;
  asin: string;
  /** ⛔ Used verbatim. The affiliate tag travels in this exact URL. */
  href: string;
  cover: CoverImage;
  /** Optional. Without it the card simply has no "see back" control. */
  backCover?: CoverImage;
  copy: Localized<
    ProductCopy & {
      /** Tells the buyer which language the book itself is written in. */
      bookLanguage: string;
      /** Shown next to the store link, never only in the footer. */
      affiliateDisclosure: string;
    }
  >;
};

export type WebProduct = {
  kind: "web";
  id: string;
  mode: PreferredMode;
  image: { src: string; width: number; height: number };
  copy: Localized<{ title: string }>;
};

export type FeaturedProduct = AppProduct | BookProduct;

const AMAZON_DISCLOSURE: Localized<string> = {
  en: "As an Amazon Associate I earn from qualifying purchases.",
  es: "Como Afiliado de Amazon, obtengo ingresos por las compras adscritas que cumplen los requisitos aplicables.",
};

export const FEATURED_PRODUCTS: readonly FeaturedProduct[] = [
  {
    kind: "app",
    id: "chesscito-learn-android",
    href: "https://play.google.com/store/apps/details?id=com.chesscito.learn",
    copy: {
      en: {
        title: "Chesscito Learn",
        subtitle: "Android app · Free, with ads",
        description: "Chess challenges & mini-games.",
        cta: "Get it on Google Play",
      },
      es: {
        title: "Chesscito Learn",
        subtitle: "App para Android · Gratis, con\u00a0anuncios",
        description: "Retos y minijuegos de ajedrez.",
        cta: "Ver en Google Play",
      },
    },
  },
  {
    kind: "book",
    id: "my-first-adventure",
    fullTitle: "Chesscito: My First Adventure",
    asin: "B0HX6PPBLM",
    href: "https://www.amazon.com/dp/B0HX6PPBLM/ref=nosim?tag=akawolfcito-20",
    cover: { src: "/art/books/my-first-adventure.webp", width: 720, height: 932 },
    backCover: { src: "/art/books/my-first-adventure-back.webp", width: 720, height: 932 },
    copy: {
      en: {
        title: "My First Adventure",
        subtitle: "Coloring Book · Ages 3–6",
        description: "31 coloring & activity pages",
        cta: "View on Amazon",
        bookLanguage: "Book in English",
        affiliateDisclosure: AMAZON_DISCLOSURE.en,
      },
      es: {
        title: "My First Adventure",
        subtitle: "Libro para colorear · 3–6\u00a0años",
        description: "31 páginas de actividades",
        cta: "Ver en Amazon",
        bookLanguage: "Libro en inglés",
        affiliateDisclosure: AMAZON_DISCLOSURE.es,
      },
    },
  },
];

export const WEB_PRODUCTS: readonly WebProduct[] = [
  {
    kind: "web",
    id: "play-web",
    mode: "play",
    image: { src: "/art/landing-home/play.webp", width: 450, height: 397 },
    copy: { en: { title: "Play Chesscito" }, es: { title: "Jugar Chesscito" } },
  },
  {
    kind: "web",
    id: "learn-web",
    mode: "learn",
    image: { src: "/art/landing-home/learn.webp", width: 450, height: 409 },
    copy: { en: { title: "Learn Chess" }, es: { title: "Aprender ajedrez" } },
  },
];
