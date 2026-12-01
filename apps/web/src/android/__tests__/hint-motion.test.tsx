import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { HintMotion } from "../hint-motion";
import type { BoardPosition, PieceId } from "@/lib/game/types";

const origin = { file: 0, rank: 0 };
const cases: [PieceId, BoardPosition][] = [
  ["rook", { file: 0, rank: 7 }],
  ["bishop", { file: 3, rank: 3 }],
  ["knight", { file: 1, rank: 2 }],
  ["pawn", { file: 0, rank: 1 }],
  ["queen", { file: 3, rank: 0 }],
  ["king", { file: 1, rank: 1 }],
];

it.each([
  origin, { file: 7, rank: 0 }, { file: 0, rank: 7 }, { file: 7, rank: 7 }, { file: 4, rank: 3 },
])("marks only the origin without leaking any trajectory from %j", (originSquare) => {
  const { container } = render(<HintMotion cue={{ stage: "path", origin: originSquare }} />);
  expect(container.querySelector("rect")).toBeInTheDocument();
  expect(container.querySelector("circle")).toBeInTheDocument();
  expect(container.querySelector("polyline")).toBeNull();
  expect(container.querySelector("polygon")).toBeNull();
});

it.each(cases)("draws the %s's legal direction on the final beat", (piece, destination) => {
  const { container } = render(<HintMotion cue={{ stage: "move", origin, destination, piece }} />);
  expect(container.querySelector("polygon")).toBeInTheDocument();
  expect(Boolean(container.querySelector("polyline"))).toBe(piece === "knight");
  expect(container.querySelectorAll("circle")).toHaveLength(1);
});
