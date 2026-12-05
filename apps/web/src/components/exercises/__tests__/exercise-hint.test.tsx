import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, waitFor } from "@testing-library/react";
import { renderWithIntl as render, screen } from "@/test-utils/render-with-intl";
import { GetPeonesSheet } from "@/components/payments/get-peones-sheet";
import { ExerciseHint } from "../exercise-hint";
import type { PeonesSpendResult } from "@/lib/peones/spend-client";

const mocks = vi.hoisted(() => ({ rail: vi.fn(), selection: vi.fn(), pay: vi.fn() }));
vi.mock("next/dynamic", () => ({
  default: () => (props: ComponentProps<typeof GetPeonesSheet>) => <GetPeonesSheet {...props} />,
}));
vi.mock("wagmi", () => ({
  useAccount: () => ({ isConnected: true, address: "0x1111111111111111111111111111111111111111" }),
  useSignMessage: () => ({ signMessageAsync: vi.fn() }),
}));
vi.mock("@/lib/payments/use-payment-rail", () => ({ usePaymentRail: mocks.rail }));
vi.mock("@/lib/payments/use-get-peones-token-selection", () => ({
  useGetPeonesTokenSelection: mocks.selection,
}));
vi.mock("@/lib/peones/telemetry", () => ({
  emitPeonesSpent: vi.fn(), emitPeonesSpendBlocked: vi.fn(),
  emitPeonesSpendBypassed: vi.fn(), emitPeonesSpendFailed: vi.fn(),
}));

const STEP = { file: 0, rank: 7 } as const;
const insufficient: PeonesSpendResult = { kind: "insufficient_balance" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rail.mockReturnValue({
    available: true, phase: "idle", result: null, pay: mocks.pay,
    reset: vi.fn(), verifyAgain: vi.fn(),
  });
  const token = { symbol: "USDC", balance: 1_000_000n, expectedAmount: 250_000n, payable: true };
  mocks.selection.mockReturnValue({
    selectedSymbol: "USDC", selected: token, tokens: [token],
    loading: false, noPayableToken: false, setSelectedSymbol: vi.fn(),
  });
});

describe("ExerciseHint top-up recovery", () => {
  it("opens checkout only on request and returns without automatically spending or paying again", async () => {
    const submit = vi.fn().mockResolvedValue(insufficient);
    const reveal = vi.fn();
    const props = { piece: "rook" as const, exerciseId: "r-1", attemptSeq: 3,
      firstStep: STEP, submitImpl: submit, onReveal: reveal };
    const view = render(<ExerciseHint {...props} />);
    expect(mocks.rail).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Hint · 1 Peón" }));
    const topUp = await screen.findByRole("button", { name: "Get Peones for a hint" });
    expect(topUp).toBeEnabled();
    expect(mocks.rail).not.toHaveBeenCalled();
    expect(reveal).not.toHaveBeenCalled();

    fireEvent.click(topUp);
    expect(screen.getByTestId("get-peones-hint-purpose")).toHaveTextContent("Unlock three hints for 1 Peón");
    expect(submit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId("get-peones-pay"));
    expect(mocks.pay).toHaveBeenCalledTimes(1);

    mocks.rail.mockReturnValue({
      available: true, phase: "success", pay: mocks.pay,
      result: { peonesCredited: 25, newBalance: 25, duplicate: false },
    });
    view.rerender(<ExerciseHint {...props} />);
    expect(screen.getByTestId("get-peones-usage")).toHaveTextContent("tap Hint to use 1 Peón");
    expect(submit).toHaveBeenCalledTimes(1);
    expect(reveal).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Back to exercise" }));
    expect(screen.queryByTestId("get-peones-done")).not.toBeInTheDocument();
    expect(mocks.pay).toHaveBeenCalledTimes(1);

    submit.mockResolvedValue({ kind: "success", wallet: "0x1111111111111111111111111111111111111111",
      target: "hint", targetId: "rook:r-1:3", requested: 1, debited: 1, newBalance: 23,
      attestationHash: "test", ledgerId: 1, duplicate: false, proBypassApplied: false,
      quotaUsed: null, quotaLimit: null } satisfies PeonesSpendResult);
    fireEvent.click(screen.getByRole("button", { name: "Hint · 1 Peón" }));
    await waitFor(() => expect(reveal).toHaveBeenCalledWith(STEP));
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.calls[1][0].idempotencyKey).toBe(submit.mock.calls[0][0].idempotencyKey);
    expect(submit.mock.calls[1][0].targetId).toBe(submit.mock.calls[0][0].targetId);
  });

  it("allows closing an unpaid checkout and retrying the same hint", async () => {
    const submit = vi.fn().mockResolvedValue(insufficient);
    render(<ExerciseHint piece="rook" exerciseId="r-1" firstStep={STEP} submitImpl={submit} />);
    fireEvent.click(screen.getByRole("button", { name: "Hint · 1 Peón" }));
    fireEvent.click(await screen.findByRole("button", { name: "Get Peones for a hint" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(mocks.pay).not.toHaveBeenCalled();
    expect(submit).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Hint · 1 Peón" }));
    await screen.findByRole("button", { name: "Get Peones for a hint" });
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it("does not mount checkout or offer a purchase when no hint can be delivered", () => {
    const submit = vi.fn();
    render(<ExerciseHint piece="rook" exerciseId="r-1" firstStep={null} submitImpl={submit} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(submit).not.toHaveBeenCalled();
    expect(mocks.rail).not.toHaveBeenCalled();
  });

  it("keeps a rejected payment separate from the hint spend", async () => {
    const submit = vi.fn().mockResolvedValue(insufficient);
    const reveal = vi.fn();
    const props = { piece: "rook" as const, exerciseId: "r-1", firstStep: STEP,
      submitImpl: submit, onReveal: reveal };
    const view = render(<ExerciseHint {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Hint · 1 Peón" }));
    fireEvent.click(await screen.findByRole("button", { name: "Get Peones for a hint" }));
    fireEvent.click(screen.getByTestId("get-peones-pay"));
    mocks.rail.mockReturnValue({ available: true, phase: "error", errorReason: "user_rejected",
      result: null, pay: mocks.pay, verifyAgain: vi.fn() });
    view.rerender(<ExerciseHint {...props} />);
    expect(screen.getByTestId("get-peones-error")).toHaveTextContent("Payment cancelled");
    expect(submit).toHaveBeenCalledTimes(1);
    expect(reveal).not.toHaveBeenCalled();
    expect(mocks.pay).toHaveBeenCalledTimes(1);
  });

  it("closes recovery when the screen advances to a differently keyed exercise", async () => {
    const submit = vi.fn().mockResolvedValue(insufficient);
    const view = render(<ExerciseHint key="rook:r-1:1" piece="rook" exerciseId="r-1"
      firstStep={STEP} submitImpl={submit} />);
    fireEvent.click(screen.getByRole("button", { name: "Hint · 1 Peón" }));
    fireEvent.click(await screen.findByRole("button", { name: "Get Peones for a hint" }));
    expect(screen.getByTestId("get-peones-hint-purpose")).toBeInTheDocument();
    view.rerender(<ExerciseHint key="rook:r-2:1" piece="rook" exerciseId="r-2"
      firstStep={STEP} submitImpl={submit} />);
    expect(screen.queryByTestId("get-peones-sheet")).not.toBeInTheDocument();
    expect(screen.getByTestId("peones-hint-button")).toHaveAttribute("data-state", "idle");
    expect(mocks.pay).not.toHaveBeenCalled();
  });

  it("ignores an old exercise's late insufficient response", async () => {
    let finish!: (result: PeonesSpendResult) => void;
    const submit = vi.fn(() => new Promise<PeonesSpendResult>((resolve) => { finish = resolve; }));
    const reveal = vi.fn();
    const view = render(<ExerciseHint key="r-1" piece="rook" exerciseId="r-1"
      firstStep={STEP} submitImpl={submit} onReveal={reveal} />);
    fireEvent.click(screen.getByRole("button", { name: "Hint · 1 Peón" }));
    view.rerender(<ExerciseHint key="r-2" piece="rook" exerciseId="r-2"
      firstStep={STEP} submitImpl={submit} onReveal={reveal} />);
    await act(async () => { finish(insufficient); });
    expect(screen.getByTestId("peones-hint-button")).toHaveAttribute("data-state", "idle");
    expect(reveal).not.toHaveBeenCalled();
    expect(mocks.rail).not.toHaveBeenCalled();
  });
});
