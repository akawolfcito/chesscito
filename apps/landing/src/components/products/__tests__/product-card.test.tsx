import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ProductCard } from "@/components/products/product-card";
import { FEATURED_PRODUCTS, type BookProduct } from "@/lib/products/catalog";
import { fireEvent } from "@testing-library/react";
import { renderWithIntl, screen } from "@/test-utils/render-with-intl";

const books = FEATURED_PRODUCTS.filter((product): product is BookProduct => product.kind === "book");
const firstBook = books[0];

describe("book card", () => {
  it("shows the approved English copy, book language and short affiliate notice", () => {
    renderWithIntl(<ProductCard product={firstBook} />);
    expect(screen.getByRole("heading", { name: "My First Adventure" })).toBeInTheDocument();
    expect(screen.getByText("Coloring Book · Ages 3–6")).toBeInTheDocument();
    expect(screen.getByText("31 coloring & activity pages")).toBeInTheDocument();
    expect(screen.getByText("Book in English")).toBeInTheDocument();
    expect(screen.getByText("As an Amazon Associate I earn from qualifying purchases.")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Chesscito: My First Adventure" })).toBeInTheDocument();
  });

  it("shows the approved Spanish copy and says the book is in English", () => {
    renderWithIntl(<ProductCard product={firstBook} />, { locale: "es" });
    expect(screen.getByText("Libro para colorear · 3–6 años")).toBeInTheDocument();
    expect(screen.getByText("31 páginas de actividades")).toBeInTheDocument();
    expect(screen.getByText("Libro en inglés")).toBeInTheDocument();
    expect(screen.getByText("Como Afiliado de Amazon, gano por compras que cumplen los requisitos.")).toBeInTheDocument();
  });

  it("turns to the back cover and back without touching the store link", () => {
    renderWithIntl(<ProductCard product={firstBook} />);
    fireEvent.click(screen.getByRole("button", { name: "See back cover" }));
    expect(screen.getByRole("img", { name: "Back cover of Chesscito: My First Adventure" })).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Chesscito: My First Adventure" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "See front cover" }));
    expect(screen.getByRole("img", { name: "Chesscito: My First Adventure" })).toBeInTheDocument();
  });

  it("has no turn control when a book has no back cover", () => {
    renderWithIntl(<ProductCard product={{ ...firstBook, backCover: undefined }} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("keeps the affiliate link intact and marks it as sponsored", () => {
    renderWithIntl(<ProductCard product={firstBook} />);
    const link = screen.getByRole("link", { name: /view on amazon/i });
    expect(link).toHaveAttribute("href", "https://www.amazon.com/dp/B0HX6PPBLM/ref=nosim?tag=akawolfcito-20");
    expect(link).toHaveAttribute("rel", "sponsored noopener");
  });
});

describe("product catalog", () => {
  it.each(books)("$id has its cover on disk, its ASIN in the link and no price", (book) => {
    expect(existsSync(resolve(process.cwd(), `public${book.cover.src}`))).toBe(true);
    if (book.backCover) expect(existsSync(resolve(process.cwd(), `public${book.backCover.src}`))).toBe(true);
    expect(book.href).toContain(`/dp/${book.asin}/`);
    expect(JSON.stringify(book.copy)).not.toMatch(/[$€]|\d\s?%/);
  });

  it("uses unique ids", () => {
    const ids = FEATURED_PRODUCTS.map((product) => product.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
