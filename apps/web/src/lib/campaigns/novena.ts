/**
 * Novena 2026 — coloring book redeemed for Peones.
 *
 * Spec: private/superpowers/specs/2026-12-08-novena-book-redemption-spec.md
 *
 * Pure and I/O-free. The SERVER clock is the authority (the spend route calls
 * `isNovenaBookOpen`); a client using it only hides a card it would not be
 * able to use anyway.
 *
 * ⛔ Dated feature: retire it in January 2027 (target, card, copy). The ledger
 * source `novena_book` stays in the DB CHECK because its rows stay.
 */

/** Dec 16 00:00 → Jan 6 23:59:59, America/Bogota (UTC-5, no DST). `closesAt`
 *  is exclusive. */
export const NOVENA_BOOK_WINDOW = {
  opensAt: "2026-12-16T05:00:00.000Z",
  closesAt: "2027-01-07T05:00:00.000Z",
} as const;

const OPENS_MS = Date.parse(NOVENA_BOOK_WINDOW.opensAt);
const CLOSES_MS = Date.parse(NOVENA_BOOK_WINDOW.closesAt);

export function isNovenaBookOpen(now: Date): boolean {
  const t = now.getTime();
  return t >= OPENS_MS && t < CLOSES_MS;
}

/** One target id for everyone: with the wallet in the idempotency key, a
 *  second redemption replays the first instead of debiting again. */
export const NOVENA_TARGET_ID = "novena-2026" as const;

export function buildNovenaIdempotencyKey(wallet: string): string {
  return `spend:novena_book:${wallet.toLowerCase()}:${NOVENA_TARGET_ID}`;
}

/** Derived from the ledger row so the email the player sends carries no
 *  wallet; the founder checks it with a read-only query on `peones_ledger.id`. */
export function novenaRedeemCode(ledgerId: number): string {
  return `NOV-${String(ledgerId).padStart(6, "0")}`;
}

export const NOVENA_SUPPORT_EMAIL = "support@chesscito.com";

export function buildNovenaMailto(code: string): string {
  const subject = encodeURIComponent(`Novena Chesscito ${code}`);
  const body = encodeURIComponent(code);
  return `mailto:${NOVENA_SUPPORT_EMAIL}?subject=${subject}&body=${body}`;
}
