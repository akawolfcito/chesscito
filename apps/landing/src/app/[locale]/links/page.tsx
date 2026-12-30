import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { LINKS_PATH, LinksPage } from "@/components/products/links-page";
import { routing } from "@/i18n/routing";

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://www.chesscito.com";

type Props = { params: Promise<{ locale: string }> };

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "products" });
  const title = t("metaTitle");
  const description = t("metaDescription");
  const images = ["/og/chesscito-landing.jpg"];
  const english = `${BASE_URL}${LINKS_PATH}`;
  const spanish = `${BASE_URL}/es${LINKS_PATH}`;
  const url = locale === "es" ? spanish : english;
  return {
    title,
    description,
    alternates: { canonical: url, languages: { en: english, es: spanish } },
    openGraph: { title, description, url, images, type: "website" },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function Page({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <LinksPage />;
}
