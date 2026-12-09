/**
 * NovenaBookCard: the coloring book for 10 Peones (dated campaign).
 * Spec: private/superpowers/specs/2026-12-08-novena-book-redemption-spec.md
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

import { NOVENA_BOOK_COPY } from "@/lib/content/editorial";
import type { PeonesSpendResult } from "@/lib/peones/spend-client";

vi.mock("wagmi", () => ({
  useAccount: vi.fn(() => ({ isConnected: true, address: W })),
  useSignMessage: vi.fn(() => ({ signMessageAsync: vi.fn() })),
}));

const usePeonesBalanceMock = vi.fn();
vi.mock("@/lib/peones/use-peones-balance", () => ({
  usePeonesBalance: () => usePeonesBalanceMock(),
}));

vi.mock("@/components/payments/get-peones-sheet", () => ({
  GetPeonesSheet: ({ open, initialAmount }: { open: boolean; initialAmount?: number }) =>
    open ? <div data-testid="get-peones-sheet-stub" data-initial={initialAmount} /> : null,
}));

vi.mock("@/lib/telemetry", () => ({ track: vi.fn() }));

vi.mock("next-intl", async () => {
  const { NOVENA_BOOK_COPY: copy } = await import("@/lib/content/editorial");
  return {
    useTranslations: () => (key: string, values?: Record<string, unknown>) => {
      let s = (copy as Record<string, string>)[key] ?? key;
      for (const [k, v] of Object.entries(values ?? {})) s = s.replace(`{${k}}`, String(v));
      return s;
    },
  };
});

import { useAccount } from "wagmi";
import { NovenaBookCard } from "../novena-book-card";

const W = "0xabcdef0123456789abcdef0123456789abcdef01";
const OPEN = new Date("2026-12-20T15:00:00.000Z");
const CLOSED = new Date("2027-01-07T05:00:00.000Z");

function balance(n: number) {
  usePeonesBalanceMock.mockReturnValue({
    state: { kind: "success", balance: n, dailyEarnedCapped: 0, dailyCap: 10, lastEventAt: null },
    refetch: vi.fn(),
  });
}

function success(ledgerId: number): PeonesSpendResult {
  return {
    kind: "success", wallet: W, target: "novena_book", targetId: "novena-2026",
    requested: 10, debited: 10, newBalance: 0, attestationHash: "h", ledgerId,
    duplicate: false, proBypassApplied: false, quotaUsed: null, quotaLimit: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  vi.mocked(useAccount).mockReturnValue({ isConnected: true, address: W } as never);
  balance(12);
});

describe("NovenaBookCard", () => {
  it("renders nothing outside the campaign window", () => {
    const { container } = render(<NovenaBookCard now={CLOSED} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing without a connected wallet", () => {
    vi.mocked(useAccount).mockReturnValue({ isConnected: false, address: undefined } as never);
    const { container } = render(<NovenaBookCard now={OPEN} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("redeems for 10 Peones with the wallet-bound key and shows the code + mailto", async () => {
    const submit = vi.fn(async () => success(123));
    render(<NovenaBookCard now={OPEN} submitImpl={submit} />);
    fireEvent.click(screen.getByTestId("novena-book-redeem"));
    await waitFor(() => expect(screen.getByTestId("novena-book-code")).toHaveTextContent("NOV-000123"));
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({
      amount: 10,
      target: "novena_book",
      targetId: "novena-2026",
      idempotencyKey: `spend:novena_book:${W}:novena-2026`,
    }));
    const mail = screen.getByTestId("novena-book-mailto");
    expect(mail.getAttribute("href")).toMatch(/^mailto:support@chesscito\.com\?/);
    expect(mail.getAttribute("href")!.toLowerCase()).not.toContain("0x");
  });

  it("remembers the code on this device after a reload", async () => {
    const submit = vi.fn(async () => success(7));
    const first = render(<NovenaBookCard now={OPEN} submitImpl={submit} />);
    fireEvent.click(screen.getByTestId("novena-book-redeem"));
    await waitFor(() => expect(screen.getByTestId("novena-book-code")).toBeInTheDocument());
    first.unmount();
    render(<NovenaBookCard now={OPEN} submitImpl={submit} />);
    expect(screen.getByTestId("novena-book-code")).toHaveTextContent("NOV-000007");
    expect(screen.queryByTestId("novena-book-redeem")).not.toBeInTheDocument();
  });

  it("with a short balance offers a top-up of the missing amount, rounded up to 5", () => {
    balance(3);
    render(<NovenaBookCard now={OPEN} />);
    expect(screen.queryByTestId("novena-book-redeem")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("novena-book-topup"));
    expect(screen.getByTestId("get-peones-sheet-stub")).toHaveAttribute("data-initial", "10");
  });

  it("rounds a gap of 1-5 Peones to the minimum pack of 5", () => {
    balance(9);
    render(<NovenaBookCard now={OPEN} />);
    fireEvent.click(screen.getByTestId("novena-book-topup"));
    expect(screen.getByTestId("get-peones-sheet-stub")).toHaveAttribute("data-initial", "5");
  });

  it("shows the error copy and keeps the button when the spend fails", async () => {
    const submit = vi.fn(async (): Promise<PeonesSpendResult> => ({ kind: "error", error: "campaign_closed" }));
    render(<NovenaBookCard now={OPEN} submitImpl={submit} />);
    fireEvent.click(screen.getByTestId("novena-book-redeem"));
    await waitFor(() => expect(screen.getByText(NOVENA_BOOK_COPY.error)).toBeInTheDocument());
    expect(screen.getByTestId("novena-book-redeem")).toBeEnabled();
  });
});
