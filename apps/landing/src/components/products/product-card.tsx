"use client";

import { useState } from "react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import type { AppProduct, BookProduct, FeaturedProduct } from "@/lib/products/catalog";

function StoreLink({ href, label, rel }: { href: string; label: string; rel: string }) {
  return (
    <a className="landing-green-cta landing-green-cta--medium product-cta" href={href} target="_blank" rel={rel}>
      {label}
      <span aria-hidden="true">&nbsp;→</span>
    </a>
  );
}

function AppCard({ product }: { product: AppProduct }) {
  const copy = product.copy[useLocale() as Locale];
  return (
    <article className="product-card product-card--app" data-product={product.id}>
      <div className="product-app-art" aria-hidden="true">
        <Image
          className="product-board-preview"
          src="/art/landing-home/learn-preview.webp"
          width={480}
          height={480}
          alt=""
          unoptimized
        />
        <Image
          className="product-wizard"
          src="/art/landing-home/avatar.webp"
          width={570}
          height={936}
          alt=""
          unoptimized
          loading="eager"
        />
      </div>
      <div className="product-copy">
        <h2 className="product-title">{copy.title}</h2>
        <p className="product-subtitle">{copy.subtitle}</p>
        <p className="product-description">{copy.description}</p>
        <StoreLink href={product.href} label={copy.cta} rel="noopener" />
      </div>
    </article>
  );
}

function BookCard({ product }: { product: BookProduct }) {
  const t = useTranslations("products");
  const [showBack, setShowBack] = useState(false);
  const copy = product.copy[useLocale() as Locale];
  return (
    <article className="product-card product-card--book" data-product={product.id}>
      <div className="book-stage">
        <div className="book" data-side={showBack ? "back" : "front"}>
          <Image
            className="book-cover"
            src={product.cover.src}
            width={product.cover.width}
            height={product.cover.height}
            alt={product.fullTitle}
            aria-hidden={showBack}
            unoptimized
            loading="eager"
          />
          {product.backCover ? (
            <Image
              className="book-cover book-cover--back"
              src={product.backCover.src}
              width={product.backCover.width}
              height={product.backCover.height}
              alt={t("backAlt", { title: product.fullTitle })}
              aria-hidden={!showBack}
              unoptimized
            />
          ) : null}
        </div>
        {product.backCover ? (
          <button type="button" className="book-turn" onClick={() => setShowBack((value) => !value)}>
            {showBack ? t("seeFront") : t("seeBack")}
          </button>
        ) : null}
      </div>
      <div className="product-copy">
        <h2 className="product-title" lang="en">{copy.title}</h2>
        <p className="product-subtitle">{copy.subtitle}</p>
        <p className="product-description">{copy.description}</p>
        <p className="product-language">{copy.bookLanguage}</p>
        {/* The purchase action stays visible independently of the book preview. */}
        {/* `sponsored` marks the affiliate link for search engines. No
            `noreferrer`: the store may need to see which site sent the visit. */}
        <StoreLink href={product.href} label={copy.cta} rel="sponsored noopener" />
      </div>
      <p className="product-disclosure">{copy.affiliateDisclosure}</p>
    </article>
  );
}

export function ProductCard({ product }: { product: FeaturedProduct }) {
  return product.kind === "book" ? <BookCard product={product} /> : <AppCard product={product} />;
}
