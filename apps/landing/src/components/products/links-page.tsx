import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { LegalFooter } from "@/components/onboarding/legal-footer";
import { ProductCard } from "@/components/products/product-card";
import { routing, type Locale } from "@/i18n/routing";
import { FEATURED_PRODUCTS, WEB_PRODUCTS } from "@/lib/products/catalog";

export const LINKS_PATH = "/links";

/** One address to share anywhere: every Chesscito product, stores first. */
export function LinksPage() {
  const t = useTranslations("products");
  const legal = useTranslations("onboarding.legal");
  const locale = useLocale() as Locale;

  return (
    <main className="links-page">
      <div className="links-screen">
        <Image
          className="links-background"
          src="/art/landing-home/background.webp"
          width={820}
          height={1458}
          alt=""
          unoptimized
          loading="eager"
        />
        <header className="links-header">
          <h1>
            <a className="links-logo" href={locale === routing.defaultLocale ? "/" : `/${locale}`} aria-label={t("homeLabel")}>
              <Image
                src="/art/landing-home/title.webp"
                width={650}
                height={293}
                alt="Chesscito"
                unoptimized
                loading="eager"
              />
            </a>
          </h1>
        </header>
        <div className="links-products">
          {FEATURED_PRODUCTS.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
        <nav className="links-doors" aria-label="Chesscito Web">
          {WEB_PRODUCTS.map(({ id, mode, image, copy }) => (
            <a key={id} className="links-door" href={`/api/enter?mode=${mode}`}>
              <Image src={image.src} width={image.width} height={image.height} alt="" unoptimized />
              <span className="links-door-label">{copy[locale].title}</span>
            </a>
          ))}
        </nav>
        <footer className="links-footer">
          <LegalFooter
            privacyLabel={legal("privacy")}
            termsLabel={legal("terms")}
            supportLabel={legal("support")}
            path={LINKS_PATH}
          />
        </footer>
      </div>
    </main>
  );
}
