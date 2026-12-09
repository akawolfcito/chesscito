import { describe, expect, it } from "vitest";

import {
  NOVENA_BOOK_WINDOW,
  NOVENA_TARGET_ID,
  buildNovenaIdempotencyKey,
  buildNovenaMailto,
  isNovenaBookOpen,
  novenaRedeemCode,
} from "@/lib/campaigns/novena";
import { SPEND_COST_BY_TARGET } from "@/lib/peones/spend-service";

const W = "0xabcdef0123456789abcdef0123456789abcdef01";

describe("novena book window (America/Bogota, UTC-5)", () => {
  const opens = Date.parse(NOVENA_BOOK_WINDOW.opensAt);
  const closes = Date.parse(NOVENA_BOOK_WINDOW.closesAt);

  it("opens at Dec 16 00:00 and closes after Jan 6 23:59:59 in UTC-5", () => {
    expect(NOVENA_BOOK_WINDOW.opensAt).toBe("2026-12-16T05:00:00.000Z");
    expect(NOVENA_BOOK_WINDOW.closesAt).toBe("2027-01-07T05:00:00.000Z");
  });

  it("is closed one millisecond before it opens", () => {
    expect(isNovenaBookOpen(new Date(opens - 1))).toBe(false);
  });

  it("is open at the opening instant and just before closing", () => {
    expect(isNovenaBookOpen(new Date(opens))).toBe(true);
    expect(isNovenaBookOpen(new Date(closes - 1))).toBe(true);
  });

  it("is closed at the closing instant (exclusive)", () => {
    expect(isNovenaBookOpen(new Date(closes))).toBe(false);
  });
});

describe("novena book contract", () => {
  it("costs 10 Peones", () => {
    expect(SPEND_COST_BY_TARGET.novena_book).toBe(10);
  });

  it("uses one fixed target id so each wallet redeems once", () => {
    expect(NOVENA_TARGET_ID).toBe("novena-2026");
    expect(buildNovenaIdempotencyKey(W.toUpperCase().replace("0X", "0x"))).toBe(
      `spend:novena_book:${W}:novena-2026`,
    );
  });

  it("derives the redeem code from the ledger row, never the wallet", () => {
    expect(novenaRedeemCode(123)).toBe("NOV-000123");
    expect(novenaRedeemCode(1234567)).toBe("NOV-1234567");
  });

  it("builds a mailto to support with the code and no wallet", () => {
    const href = buildNovenaMailto("NOV-000123");
    expect(href.startsWith("mailto:support@chesscito.com?")).toBe(true);
    expect(decodeURIComponent(href)).toContain("NOV-000123");
    expect(href.toLowerCase()).not.toContain("0x");
  });
});

describe("novena_book ledger source in migrations", () => {
  // The pending board_cosmetics migration redefines the same CHECK; if it
  // dropped novena_book, applying it after the campaign would fail on the
  // existing rows (red-team P0-1).
  it.each([
    "20261208000000_peones_novena_book_source.sql",
    "20261114000000_board_cosmetics.sql",
  ])("%s keeps novena_book in peones_ledger_source_check", async (file) => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const sql = readFileSync(join(process.cwd(), "supabase/migrations", file), "utf8");
    const check = sql.slice(sql.lastIndexOf("add constraint peones_ledger_source_check"));
    expect(check.slice(0, check.indexOf("));"))).toContain("'novena_book'");
  });
});
