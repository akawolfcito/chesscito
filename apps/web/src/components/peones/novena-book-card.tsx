"use client";

/**
 * NovenaBookCard: the Novena 2026 coloring book for 10 Peones.
 *
 * Spec: private/superpowers/specs/2026-12-08-novena-book-redemption-spec.md
 *
 * Dated campaign (Dec 16 → Jan 6, America/Bogota). The server refuses the
 * spend outside the window; hiding the card here is cosmetic. Shown to any
 * connected wallet (MiniPay and Play web); Learn/Android have no wallet and
 * never render it.
 *
 * Delivery is manual on purpose: the player emails the code, the founder
 * replies with the PDF. No email is stored on our side, and the code is
 * derived from the ledger row, not the wallet.
 *
 * ⛔ Retire in January 2027 together with the `novena_book` spend target.
 */

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useAccount, useSignMessage } from "wagmi";

import { GetPeonesSheet } from "@/components/payments/get-peones-sheet";
import {
  buildNovenaIdempotencyKey,
  buildNovenaMailto,
  isNovenaBookOpen,
  NOVENA_SUPPORT_EMAIL,
  NOVENA_TARGET_ID,
  novenaRedeemCode,
} from "@/lib/campaigns/novena";
import { submitPeonesSpend } from "@/lib/peones/spend-client";
import { SPEND_COST_BY_TARGET } from "@/lib/peones/spend-service";
import { usePeonesBalance } from "@/lib/peones/use-peones-balance";
import { track } from "@/lib/telemetry";

const COST = SPEND_COST_BY_TARGET.novena_book;
const CODE_KEY_PREFIX = "chesscito:novena-book-code:";

type Props = {
  /** Test seam; production uses the device clock (the server re-checks). */
  now?: Date;
  /** Test seam; production uses the shared spend client. */
  submitImpl?: typeof submitPeonesSpend;
  /** Top-up sheet scrim, so it stacks above the modal hosting this card. */
  rechargeScrimZClassName?: string;
};

function readStoredCode(wallet: string): string | null {
  try {
    return window.localStorage.getItem(CODE_KEY_PREFIX + wallet.toLowerCase());
  } catch {
    return null;
  }
}

/** Missing Peones rounded up to the pack ladder (multiples of 5, min 5). */
function topUpAmountFor(balance: number): number {
  return Math.max(5, Math.ceil((COST - balance) / 5) * 5);
}

export function NovenaBookCard({ now, submitImpl, rechargeScrimZClassName }: Props) {
  const t = useTranslations("NOVENA_BOOK_COPY");
  const { address, isConnected } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const { state, refetch } = usePeonesBalance();
  const [code, setCode] = useState<string | null>(() =>
    address ? readStoredCode(address) : null,
  );
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);

  if (!isConnected || !address || !isNovenaBookOpen(now ?? new Date())) return null;

  const balance = state.kind === "success" ? state.balance : null;
  const canRedeem = balance !== null && balance >= COST;

  async function redeem() {
    if (!address) return;
    setBusy(true);
    setFailed(false);
    track("novena_book_redeem", { stage: "start" });
    const result = await (submitImpl ?? submitPeonesSpend)({
      wallet: address,
      amount: COST,
      target: "novena_book",
      targetId: NOVENA_TARGET_ID,
      idempotencyKey: buildNovenaIdempotencyKey(address),
      signMessage: ({ message }) => signMessageAsync({ message }),
      metadata: { surface: "novena_book" },
    });
    setBusy(false);
    if (result.kind === "success") {
      const next = novenaRedeemCode(result.ledgerId);
      try {
        window.localStorage.setItem(CODE_KEY_PREFIX + address.toLowerCase(), next);
      } catch {
        // Storage full or blocked: the code still shows now, and a repeat
        // redemption replays the same ledger row instead of charging again.
      }
      setCode(next);
      track("novena_book_redeem", { stage: "success", duplicate: result.duplicate });
      return;
    }
    setFailed(true);
    track("novena_book_redeem", {
      stage: "failed",
      reason: result.kind === "error" ? result.error : result.kind,
    });
  }

  return (
    <section
      className="mt-3 rounded-2xl border border-white/15 bg-white/5 p-4 text-sm"
      data-testid="novena-book-card"
      aria-label={t("title")}
    >
      <h3 className="text-base font-semibold">{t("title")}</h3>
      <p className="mt-1 opacity-80">{t("body")}</p>

      {code ? (
        <div className="mt-3">
          <p className="opacity-80">{t("codeLabel")}</p>
          <p className="mt-1 text-lg font-bold tabular-nums" data-testid="novena-book-code">
            {code}
          </p>
          <a
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-white/15 px-4 font-semibold"
            data-testid="novena-book-mailto"
            href={buildNovenaMailto(code)}
          >
            {t("emailCta")}
          </a>
          <p className="mt-2 opacity-70">{t("emailHint", { email: NOVENA_SUPPORT_EMAIL })}</p>
        </div>
      ) : canRedeem ? (
        <button
          type="button"
          className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-white/15 px-4 font-semibold disabled:opacity-60"
          data-testid="novena-book-redeem"
          disabled={busy}
          onClick={() => void redeem()}
        >
          {busy ? t("redeeming") : t("redeem", { cost: COST })}
        </button>
      ) : balance !== null ? (
        <>
          <p className="mt-2 opacity-80">{t("short", { cost: COST })}</p>
          <button
            type="button"
            className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-white/15 px-4 font-semibold"
            data-testid="novena-book-topup"
            onClick={() => setTopUpOpen(true)}
          >
            {t("topUp", { amount: topUpAmountFor(balance) })}
          </button>
        </>
      ) : null}

      {failed ? (
        <p className="mt-2" role="alert">
          {t("error")}
        </p>
      ) : null}

      {topUpOpen && balance !== null ? (
        <GetPeonesSheet
          open
          onOpenChange={setTopUpOpen}
          initialAmount={topUpAmountFor(balance)}
          onSuccess={() => void refetch()}
          scrimZClassName={rechargeScrimZClassName}
        />
      ) : null}
    </section>
  );
}
