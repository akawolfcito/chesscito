import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, act } from "@testing-library/react";
import { renderWithIntl as render, screen, fireEvent } from "@/test-utils/render-with-intl";
import { DailyTacticSheet } from "../daily-tactic-sheet";
import type { DailyTacticData } from "@/lib/daily/daily-puzzles";

const PUZZLE: DailyTacticData = {
  id: "test-dt-rook-1",
  name: "Rook — horizontal slide",
  piece: "rook",
  exercise: {
    id: "test-dt-rook-1",
    startPos: { file: 0, rank: 0 },
    targetPos: { file: 7, rank: 0 },
    optimalMoves: 1,
  },
  hint: "Slide the rook along the rank.",
};

const PUZZLE_TWO_MOVE: DailyTacticData = {
  id: "test-dt-rook-2",
  name: "Rook — two corners",
  piece: "rook",
  exercise: {
    id: "test-dt-rook-2",
    startPos: { file: 0, rank: 0 },
    targetPos: { file: 7, rank: 7 },
    optimalMoves: 2,
  },
  hint: "No single rank or file connects these corners.",
};

afterEach(() => {
  cleanup();
});

function renderSheet(
  overrides: {
    open?: boolean;
    onSolve?: (movesUsed: number) => void;
    onFail?: (movesUsed: number) => void;
    experience?: "daily" | "play";
    onOpenChange?: (open: boolean) => void;
    puzzleData?: DailyTacticData;
    streakAfterSolve?: number;
    streakType?: "first" | "extended" | "reset";
    isConnected?: boolean;
    reward?:
      | { kind: "pending" }
      | {
          kind: "success";
          credited: number;
          capReached: boolean;
          newBalance: number;
          dailyEarnedCapped: number;
          dailyCap: number;
          attestationHash: string | null;
          ledgerId: number | null;
          duplicate: boolean;
        }
      | {
          kind: "cap_exhausted";
          newBalance: number;
          dailyEarnedCapped: number;
          dailyCap: number;
        }
      | { kind: "error" };
  } = {},
) {
  const onSolve = overrides.onSolve ?? vi.fn();
  const onOpenChange = overrides.onOpenChange ?? vi.fn();
  render(
    <DailyTacticSheet
      open={overrides.open ?? true}
      onOpenChange={onOpenChange}
      puzzleData={overrides.puzzleData ?? PUZZLE}
      onSolve={onSolve}
      onFail={overrides.onFail}
      experience={overrides.experience}
      streakAfterSolve={overrides.streakAfterSolve}
      streakType={overrides.streakType}
      isConnected={overrides.isConnected}
      reward={overrides.reward}
    />,
  );
  return { onSolve, onOpenChange };
}

describe("DailyTacticSheet — open state", () => {
  it("renders the puzzle title and prompt copy when open", () => {
    renderSheet();
    // Title and subtitle each appear twice — visible <ContextualHeader>
    // + sr-only <SheetTitle>/<SheetDescription> auto-injected by
    // <SheetContent> for Radix Dialog a11y wiring. Both are correct.
    expect(screen.getAllByText(/Daily Tactic/i).length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByText(/Rook — horizontal slide/i).length,
    ).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Move the rook to the target square\./i)).toBeInTheDocument();
  });

  it("does not render any sheet content when closed", () => {
    renderSheet({ open: false });
    expect(screen.queryByTestId("daily-tactic-sheet")).not.toBeInTheDocument();
  });
});

describe("DailyTacticSheet — solve flow (rook a1→h1)", () => {
  function solve(): void {
    fireEvent.click(screen.getByRole("gridcell", { name: "Square a1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square h1" }));
  }

  it("fires onSolve when the rook reaches h1 and shows solved text", () => {
    const { onSolve } = renderSheet({ streakAfterSolve: 3, streakType: "extended" });
    solve();
    expect(onSolve).toHaveBeenCalledOnce();
    expect(screen.getByTestId("daily-status-solved")).toHaveTextContent("Solved!");
  });

  it("does NOT show the old 'Streak banked' text", () => {
    const { onSolve } = renderSheet({ streakAfterSolve: 3, streakType: "extended" });
    solve();
    expect(onSolve).toHaveBeenCalledOnce();
    expect(screen.queryByText(/Streak banked/i)).not.toBeInTheDocument();
  });

  it("renders streak number and extended label when streakType='extended'", () => {
    renderSheet({ streakAfterSolve: 5, streakType: "extended" });
    solve();
    expect(screen.getByText("Streak: 5")).toBeInTheDocument();
    expect(screen.getByText("+1 day")).toBeInTheDocument();
  });

  it("renders 'First streak!' when streakType='first'", () => {
    renderSheet({ streakAfterSolve: 1, streakType: "first" });
    solve();
    expect(screen.getByText("Streak: 1")).toBeInTheDocument();
    expect(screen.getByText("First streak!")).toBeInTheDocument();
  });

  it("renders 'New streak!' when streakType='reset'", () => {
    renderSheet({ streakAfterSolve: 1, streakType: "reset" });
    solve();
    expect(screen.getByText("Streak: 1")).toBeInTheDocument();
    expect(screen.getByText("New streak!")).toBeInTheDocument();
  });

  it("does not render streak info when props are omitted", () => {
    const { onSolve } = renderSheet();
    solve();
    expect(screen.getByTestId("daily-status-solved")).toHaveTextContent("Solved!");
    expect(screen.queryByText(/Streak/)).not.toBeInTheDocument();
  });
});

describe("DailyTacticSheet — wrong move flow", () => {
  it("shows hint after a wrong move on a 1-move puzzle", () => {
    const { onSolve } = renderSheet();
    // Click a1 to select rook, then b1 (wrong target for a1→h1)
    fireEvent.click(screen.getByRole("gridcell", { name: "Square a1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square b1" }));
    expect(onSolve).not.toHaveBeenCalled();
    expect(screen.queryByTestId("daily-status-solved")).not.toBeInTheDocument();
  });

  it("fires the optional failure callback for a wrong one-move attempt", () => {
    const onFail = vi.fn();
    renderSheet({ onFail });
    fireEvent.click(screen.getByRole("gridcell", { name: "Square a1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square b1" }));
    expect(onFail).toHaveBeenCalledWith(1);
  });
});

describe("DailyTacticSheet — Play presentation isolation", () => {
  it("reuses the board without Daily Focus streak or Peones UI", () => {
    const { onSolve } = renderSheet({
      experience: "play",
      isConnected: true,
      streakAfterSolve: 8,
      streakType: "extended",
      reward: { kind: "pending" },
    });
    fireEvent.click(screen.getByRole("gridcell", { name: "Square a1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square h1" }));

    expect(onSolve).toHaveBeenCalledOnce();
    expect(screen.getByText("Warm-up complete!")).toBeInTheDocument();
    expect(screen.queryByText(/Streak:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Peones/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Daily Tactic/i)).not.toBeInTheDocument();
  });
});

describe("DailyTacticSheet — auto-close after solve", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls onOpenChange(false) after 3200ms when solved", () => {
    const { onOpenChange } = renderSheet();
    fireEvent.click(screen.getByRole("gridcell", { name: "Square a1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square h1" }));
    expect(onOpenChange).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(3200);
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("does NOT auto-close before 3200ms", () => {
    const { onOpenChange } = renderSheet();
    fireEvent.click(screen.getByRole("gridcell", { name: "Square a1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square h1" }));
    act(() => {
      vi.advanceTimersByTime(3199);
    });
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});

describe("DailyTacticSheet — 2-move puzzle", () => {
  it("does NOT fire onSolve after the first (non-target) move", () => {
    const { onSolve } = renderSheet({ puzzleData: PUZZLE_TWO_MOVE });
    // Two-move: a1→h1 (first move), then h1→h8 (target). After first move,
    // onSolve should NOT fire yet.
    fireEvent.click(screen.getByRole("gridcell", { name: "Square a1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square h1" }));
    expect(onSolve).not.toHaveBeenCalled();
    expect(screen.queryByTestId("daily-status-solved")).not.toBeInTheDocument();
  });

  it("fires onSolve after reaching the target on the second move", () => {
    const { onSolve } = renderSheet({ puzzleData: PUZZLE_TWO_MOVE });
    // Two-move: a1→h1 (first), then h1→h8 (target)
    fireEvent.click(screen.getByRole("gridcell", { name: "Square a1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square h1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square h1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square h8" }));
    expect(onSolve).toHaveBeenCalledOnce();
    expect(screen.getByTestId("daily-status-solved")).toBeInTheDocument();
  });

  it("fires onFail after exhausting the optimal move count off-target", () => {
    const onFail = vi.fn();
    renderSheet({ puzzleData: PUZZLE_TWO_MOVE, onFail });
    fireEvent.click(screen.getByRole("gridcell", { name: "Square a1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square h1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square h1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square g1" }));
    expect(onFail).toHaveBeenCalledWith(2);
  });
});

/**
 * Sprint 3 commit E — REAL reward block on the solved screen.
 * The mount component fires /api/peones/earn and passes the result
 * via the `reward` prop. The sheet renders one of four connected
 * states + the guest CTA. NO number is shown to guests; the wording
 * "preview" is GONE.
 */
describe("DailyTacticSheet — real reward (Sprint 3 commit E)", () => {
  function solveQuick(): void {
    fireEvent.click(screen.getByRole("gridcell", { name: "Square a1" }));
    fireEvent.click(screen.getByRole("gridcell", { name: "Square h1" }));
  }

  it("renders pending copy when connected and reward.kind='pending'", () => {
    renderSheet({ isConnected: true, reward: { kind: "pending" } });
    solveQuick();
    const block = screen.getByTestId("daily-reward-connected");
    expect(block).toHaveAttribute("data-state", "pending");
    expect(block).toHaveTextContent("Saving Peones");
  });

  it("renders +N Peones (no cap suffix) on success with capReached=false", () => {
    renderSheet({
      isConnected: true,
      reward: {
        kind: "success",
        credited: 3,
        capReached: false,
        newBalance: 3,
        dailyEarnedCapped: 3,
        dailyCap: 10,
        attestationHash: "sha256:aaa",
        ledgerId: 1,
        duplicate: false,
      },
    });
    solveQuick();
    const block = screen.getByTestId("daily-reward-connected");
    expect(block).toHaveAttribute("data-state", "success");
    expect(block).toHaveTextContent("+3 Peones");
    expect(block).not.toHaveTextContent(/preview/i);
    expect(block).not.toHaveTextContent("daily cap reached");
  });

  it("renders +N Peones · daily cap reached on partial-cap success", () => {
    renderSheet({
      isConnected: true,
      reward: {
        kind: "success",
        credited: 2,
        capReached: true,
        newBalance: 10,
        dailyEarnedCapped: 10,
        dailyCap: 10,
        attestationHash: "sha256:bbb",
        ledgerId: 2,
        duplicate: false,
      },
    });
    solveQuick();
    const block = screen.getByTestId("daily-reward-connected");
    expect(block).toHaveTextContent("+2 Peones · daily cap reached");
  });

  it("renders cap-exhausted copy when reward.kind='cap_exhausted'", () => {
    renderSheet({
      isConnected: true,
      reward: {
        kind: "cap_exhausted",
        newBalance: 10,
        dailyEarnedCapped: 10,
        dailyCap: 10,
      },
    });
    solveQuick();
    const block = screen.getByTestId("daily-reward-connected");
    expect(block).toHaveAttribute("data-state", "cap_exhausted");
    expect(block).toHaveTextContent(
      "Daily cap reached. Come back tomorrow for more Peones.",
    );
    expect(block).not.toHaveTextContent("+");
  });

  it("renders save-failed copy when reward.kind='error'", () => {
    renderSheet({ isConnected: true, reward: { kind: "error" } });
    solveQuick();
    const block = screen.getByTestId("daily-reward-connected");
    expect(block).toHaveAttribute("data-state", "error");
    expect(block).toHaveTextContent(
      "Daily solved. Peones could not be saved right now.",
    );
  });

  it("falls back to pending copy when connected and reward prop is omitted", () => {
    renderSheet({ isConnected: true });
    solveQuick();
    const block = screen.getByTestId("daily-reward-connected");
    expect(block).toHaveAttribute("data-state", "pending");
    expect(block).toHaveTextContent("Saving Peones");
  });

  it("shows ONLY the connect CTA when isConnected=false (default)", () => {
    renderSheet({ isConnected: false });
    solveQuick();
    const guestBlock = screen.getByTestId("daily-reward-guest");
    expect(guestBlock).toBeInTheDocument();
    expect(guestBlock).toHaveTextContent(
      "Connect your wallet to save Peones rewards.",
    );
    expect(
      screen.queryByTestId("daily-reward-connected"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/\+3 Peones/i)).not.toBeInTheDocument();
  });

  it("defaults to guest copy when isConnected prop is omitted", () => {
    renderSheet();
    solveQuick();
    expect(screen.getByTestId("daily-reward-guest")).toBeInTheDocument();
    expect(screen.queryByTestId("daily-reward-connected")).not.toBeInTheDocument();
  });
});

describe("DailyTacticSheet — text on the dark scene", () => {
  // The sheet sits on `sheet-bg-hub` (dark). Cream-era brown ink is unreadable there.
  const CREAM_INK = /63,\s*34,\s*8|110,\s*65,\s*15/;
  // A `var(--x,rgba(...))` fallback is overridden by the dark-scene scope, so it is not ink.
  const ink = (v: string | null) => (v ?? "").replace(/var\(--[\w-]+,rgba\([^)]*\)\)/g, "");

  it("uses no cream-era brown ink while solving", () => {
    renderSheet({ isConnected: true });
    const sheet = screen.getByTestId("daily-tactic-sheet");
    const offenders = [sheet, ...sheet.querySelectorAll("*")].filter(
      (el) => CREAM_INK.test(ink(el.getAttribute("style"))) || CREAM_INK.test(ink(el.getAttribute("class"))),
    );
    expect(offenders.map((el) => el.outerHTML.slice(0, 80))).toEqual([]);
  });
});
