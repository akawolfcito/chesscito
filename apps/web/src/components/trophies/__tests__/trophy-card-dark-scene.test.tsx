import { describe, it, expect, afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
import { renderWithIntl as render } from "@/test-utils/render-with-intl";
import { TrophyCard } from "../trophy-card";
import type { VictoryEntry } from "@/lib/game/victory-events";

const ENTRY: VictoryEntry = {
  tokenId: 1657n,
  player: "0x1111111111111111111111111111111111111111",
  difficulty: 1,
  totalMoves: 34,
  timeMs: 201_000,
  blockNumber: 1n,
  logIndex: 0,
  timestamp: 1_796_000_000,
};

// Hall of Fame and the victory list both sit on the dark scene now.
// Cream-era brown ink is unreadable there.
const CREAM_INK = /63,\s*34,\s*8|110,\s*65,\s*15/;

afterEach(cleanup);

describe("TrophyCard (compact) on the dark scene", () => {
  it.each([
    ["hall-of-fame", 1],
    ["hall-of-fame", 5],
    ["victory", undefined],
  ] as const)("uses no cream-era brown ink (%s, rank %s)", (variant, rank) => {
    const { container } = render(<TrophyCard entry={ENTRY} variant={variant} rank={rank} />);
    const offenders = [...container.querySelectorAll("*")].filter(
      (el) => CREAM_INK.test(el.getAttribute("style") ?? "") || CREAM_INK.test(el.getAttribute("class") ?? ""),
    );
    expect(offenders.map((el) => el.outerHTML.slice(0, 80))).toEqual([]);
  });
});
