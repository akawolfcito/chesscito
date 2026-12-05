import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen } from "@testing-library/react";

import { renderWithAppProviders } from "@/test-utils/render-with-app-providers";
import { ContentCatalogProvider } from "@/lib/content/catalog-context";
import { EXERCISES, LABYRINTHS } from "@/lib/game/exercises";
import { GENERATED_EXERCISE_DESCRIPTIONS } from "@/lib/game/generated/puzzles.generated";
import { markMilestonesSeeded } from "@/lib/progression/seed-milestones";
import {
  dailySessionStorageKey,
  pieceProgressStorageKey,
} from "@/lib/lite-progress-storage";
import {
  buildContentId,
  FREE_EXTRA_QUOTA,
} from "@/lib/daily/session-quota";
import { todayUtc } from "@/lib/daily/progress";
import type { Exercise } from "@/lib/game/types";

const liteMode = vi.hoisted(() => ({ value: true }));

vi.mock("@/lib/feature-flags", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/feature-flags")>();
  return {
    ...actual,
    get CHESSCITO_MODE() {
      return liteMode.value ? ("learn" as const) : ("play" as const);
    },
    get CHESSCITO_LITE_MODE() {
      return liteMode.value;
    },
    isLearnMode: () => liteMode.value,
    isPlayMode: () => !liteMode.value,
    isFullMode: () => false,
  };
});

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    back: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
  Link: ({ children }: { children: ReactNode }) => <>{children}</>,
  usePathname: () => "/exercises",
  redirect: (path: string) => path,
  getPathname: ({ href }: { href: string }) => href,
}));

class NoopIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
  root = null;
  rootMargin = "";
  thresholds: number[] = [];
}
vi.stubGlobal("IntersectionObserver", NoopIntersectionObserver);

const { ExercisesScreen } = await import("../exercises-screen");

/** Twelve reachable one-move exercises: enough pool to have an 11th and a 12th
 *  past a limit of ten, so the boundary is a real row and not the end of the
 *  list. Ids are `t-rook-N`; `N` is 1-based and matches the drawer label. */
const ROOK_POOL: Exercise[] = Array.from({ length: 12 }, (_, i) => ({
  id: `t-rook-${i + 1}`,
  startPos: { file: 0, rank: i % 8 },
  targetPos: { file: 7, rank: i % 8 },
  optimalMoves: 1,
}));

const ROOK_LAB: Exercise = {
  id: "t-lab-1",
  startPos: { file: 3, rank: 0 },
  targetPos: { file: 3, rank: 7 },
  optimalMoves: 1,
  obstacles: [],
};

/**
 * A day in which the player solved the first `count` exercises.
 *
 * Stars and the quota ledger are seeded TOGETHER because that is the only state
 * a real session can produce: `recordExtraConsumed` fires from the same handler
 * that persists the stars. Seeding the ledger alone builds a player who spent
 * ten slots without completing anything, and the drawer's OTHER lock — the
 * linear path (`index > lastCompleted + 1`) — then hides the quota lock behind
 * itself, so the assertion would pass for the wrong reason.
 *
 * `quotaDate` exists only for the UTC-rollover case, where yesterday's ledger
 * must be discarded while the stars (which are not date-scoped) survive.
 */
function seedDay(count: number, opts: { quotaDate?: string } = {}) {
  const solved = ROOK_POOL.slice(0, count);

  const stars: Record<string, number> = {};
  for (const ex of solved) stars[ex.id] = 3;
  window.localStorage.setItem(
    pieceProgressStorageKey("rook"),
    JSON.stringify({ piece: "rook", currentId: null, stars }),
  );

  window.localStorage.setItem(
    dailySessionStorageKey(),
    JSON.stringify({
      date: opts.quotaDate ?? todayUtc(),
      consumedContentIds: solved.map((ex) =>
        buildContentId("exercise", "rook", ex.id),
      ),
      paidUnlocked: 0,
    }),
  );
}

/* ⚠️ `showLanePathRows` is asked for EXPLICITLY. LEARN stopped drawing lane
   rows on 2026-08-21 — mini-games live in the Library (`/minigames`) — but the
   subject of this file is not the separation: it enters lane content through
   the path because that is the shortest way to reach the code under test.
   Asking for the rows keeps that entry available without weakening what LEARN
   actually ships. */
function renderScreen(slot?: string, withLab = false) {
  return renderWithAppProviders(
    <ContentCatalogProvider
      value={{
        exercises: { ...EXERCISES, rook: ROOK_POOL },
        labyrinths: { ...LABYRINTHS, rook: withLab ? [ROOK_LAB] : [] },
        descriptions: GENERATED_EXERCISE_DESCRIPTIONS,
      }}
    >
      <ExercisesScreen slot={slot} showLanePathRows />
    </ContentCatalogProvider>,
  );
}

async function openDrawer() {
  const trigger = await screen.findByTestId("piece-chip-trigger");
  fireEvent.click(trigger);
}

/** The drawer row for pool exercise `n` (1-based), by its fallback description. */
async function row(n: number): Promise<HTMLButtonElement> {
  const label = await screen.findByText(`Exercise ${n}`);
  const button = label.closest("button");
  if (!button) throw new Error(`No drawer row for exercise ${n}`);
  return button as HTMLButtonElement;
}

function isQuotaLocked(button: HTMLButtonElement): boolean {
  return button.getAttribute("data-quota-locked") === "true";
}

beforeEach(() => {
  liteMode.value = true;
  window.localStorage.clear();
  markMilestonesSeeded();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Learn curriculum access with an exhausted Focus day", () => {
  it.each([undefined, "curriculum", "daily", "challenge"])(
    "opens the next exercise while keeping later exercises pedagogically locked (%s)",
    async (slot) => {
      seedDay(FREE_EXTRA_QUOTA);
      renderScreen(slot);
      await openDrawer();

      expect(await row(1)).not.toHaveAttribute("data-locked");
      expect(await row(11)).not.toHaveAttribute("data-locked");
      const later = await row(12);
      expect(later).toHaveAttribute("data-locked", "true");
      expect(isQuotaLocked(later)).toBe(false);
      fireEvent.click(later);
      expect(screen.getByText("Complete the preceding exercises to unlock this one.")).toBeInTheDocument();
    },
  );

  it("keeps the next exercise available after a remount", async () => {
    seedDay(FREE_EXTRA_QUOTA);
    renderScreen("curriculum");
    await openDrawer();
    expect(isQuotaLocked(await row(11))).toBe(false);
    cleanup();
    renderScreen("curriculum");
    await openDrawer();
    expect(isQuotaLocked(await row(11))).toBe(false);
  });

  it("preserves labyrinth access under its own rules", async () => {
    seedDay(FREE_EXTRA_QUOTA);
    renderScreen(undefined, true);
    await openDrawer();
    const lab = (await screen.findByText("Special Training 1")).closest("button");
    expect(lab).not.toHaveAttribute("data-quota-locked");
  });
});
